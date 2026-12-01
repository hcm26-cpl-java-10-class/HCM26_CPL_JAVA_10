package com.example.starter_project_2025.system.auth.twofactor;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.auth.util.MailUtil;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;
import org.thymeleaf.exceptions.TemplateEngineException;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.concurrent.atomic.AtomicBoolean;

@Slf4j
@Service
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class TwoFactorService {

    UserRepository userRepository;
    UserTwoFactorRepository twoFactorRepository;
    TwoFactorRecoveryCodeService recoveryCodeService;
    TwoFactorSecretEncryptionService encryptionService;
    PreAuthTokenService preAuthTokenService;
    TwoFactorRateLimiter rateLimiter;
    TotpService totpService;
    PasswordEncoder passwordEncoder;
    RefreshTokenService refreshTokenService;
    MailUtil mailUtil;
    Clock clock = Clock.systemUTC();

    @NonFinal
    @Value("${app.security.2fa.issuer:${spring.application.name}}")
    String issuer;

    @NonFinal
    @Value("${spring.mail.username}")
    String senderEmail;

    public boolean isEnabled(Long userId) {
        return twoFactorRepository.findByUser_Id(userId)
                .map(UserTwoFactor::isEnabled)
                .orElse(false);
    }

    public String createPreAuthToken(User user, boolean rememberMe, boolean googleLogin) {
        return preAuthTokenService.create(user.getEmail(), rememberMe, googleLogin);
    }

    @Transactional
    public TwoFactorSetup setup(Long userId) {
        User user = findUser(userId);
        UserTwoFactor factor = twoFactorRepository.findByUserIdForUpdate(userId)
                .orElseGet(() -> {
                    UserTwoFactor created = new UserTwoFactor();
                    created.setUser(user);
                    return created;
                });
        if (factor.isEnabled()) {
            throw new BadRequestException("Two-factor authentication is already enabled");
        }

        String secret = totpService.generateSecret();
        factor.setEnabled(false);
        factor.setEncryptedSecret(null);
        factor.setEnabledAt(null);
        factor.setLastUsedTimeStep(null);
        factor.setPendingEncryptedSecret(encryptionService.encrypt(userId, secret));
        twoFactorRepository.save(factor);

        String otpAuthUri = totpService.createOtpAuthUri(issuer, user.getEmail(), secret);
        return new TwoFactorSetup(otpAuthUri, totpService.createQrDataUri(otpAuthUri), secret);
    }

    @Transactional
    public EnableResult enable(Long userId, String code, String clientIp, String currentSessionId) {
        UserTwoFactor factor = lockFactor(userId);
        if (factor.isEnabled() || !StringUtils.hasText(factor.getPendingEncryptedSecret())) {
            throw new BadRequestException("Start two-factor setup before enabling it");
        }
        rateLimiter.ensureAllowed(userId, clientIp);

        String secret = encryptionService.decrypt(userId, factor.getPendingEncryptedSecret());
        OptionalLong matchedStep = totpService.verifyCode(secret, code);
        if (matchedStep.isEmpty()) {
            failAttempt(userId, clientIp);
        }

        factor.setEncryptedSecret(factor.getPendingEncryptedSecret());
        factor.setPendingEncryptedSecret(null);
        factor.setEnabled(true);
        factor.setEnabledAt(LocalDateTime.now(clock));
        factor.setLastUsedTimeStep(matchedStep.getAsLong());
        twoFactorRepository.save(factor);

        List<String> recoveryCodes = recoveryCodeService.replaceCodes(factor.getUser());
        rateLimiter.clear(userId, clientIp);
        refreshTokenService.revokeOtherSessions(userId, requireCurrentSessionId(currentSessionId), "TWO_FACTOR_ENABLED");
        AtomicBoolean notificationSent = sendNotice(factor.getUser(), "Two-factor authentication enabled",
                "Two-factor authentication has been enabled for your account.");
        return new EnableResult(recoveryCodes, notificationSent);
    }

    @Transactional
    public void disable(
            Long userId,
            String password,
            String code,
            String clientIp,
            String currentSessionId
    ) {
        UserTwoFactor factor = lockEnabledFactor(userId);
        rateLimiter.ensureAllowed(userId, clientIp);
        verifyPassword(factor.getUser(), password, userId, clientIp);
        verifySecondFactor(factor, code, clientIp);

        factor.setEnabled(false);
        factor.setEncryptedSecret(null);
        factor.setPendingEncryptedSecret(null);
        factor.setEnabledAt(null);
        factor.setLastUsedTimeStep(null);
        twoFactorRepository.save(factor);
        recoveryCodeService.deleteAll(userId);
        refreshTokenService.revokeOtherSessions(userId, requireCurrentSessionId(currentSessionId), "TWO_FACTOR_DISABLED");
        sendNotice(factor.getUser(), "Two-factor authentication disabled",
                "Two-factor authentication has been disabled for your account.");
    }

    @Transactional
    public List<String> regenerateRecoveryCodes(
            Long userId,
            String password,
            String code,
            String clientIp,
            String currentSessionId
    ) {
        UserTwoFactor factor = lockEnabledFactor(userId);
        rateLimiter.ensureAllowed(userId, clientIp);
        verifyPassword(factor.getUser(), password, userId, clientIp);
        verifySecondFactor(factor, code, clientIp);

        List<String> recoveryCodes = recoveryCodeService.replaceCodes(factor.getUser());
        refreshTokenService.revokeOtherSessions(
                userId, requireCurrentSessionId(currentSessionId), "TWO_FACTOR_RECOVERY_CODES_REGENERATED");
        return recoveryCodes;
    }

    @Transactional
    public PendingLogin verifyLogin(String preAuthToken, String code, String clientIp) {
        PreAuthTokenService.PendingLogin pendingLogin = preAuthTokenService.read(preAuthToken);
        User user = userRepository.findByEmailIgnoreCase(pendingLogin.email())
                .orElseThrow(() -> new TwoFactorVerificationException(0));
        UserTwoFactor factor = lockEnabledFactor(user.getId());
        rateLimiter.ensureAllowed(user.getId(), clientIp);
        verifySecondFactor(factor, code, clientIp);
        return new PendingLogin(user, pendingLogin.rememberMe(), pendingLogin.googleLogin());
    }

    @Transactional
    public void adminReset(Long adminUserId, Long targetUserId, String reason) {
        if (adminUserId == null || adminUserId.equals(targetUserId)) {
            throw new BadRequestException("An administrator cannot reset their own two-factor authentication");
        }
        if (!StringUtils.hasText(reason)) {
            throw new BadRequestException("A reset reason is required");
        }

        User target = findUser(targetUserId);
        Optional<UserTwoFactor> factor = twoFactorRepository.findByUserIdForUpdate(targetUserId);
        factor.ifPresent(value -> {
            value.setEnabled(false);
            value.setEncryptedSecret(null);
            value.setPendingEncryptedSecret(null);
            value.setEnabledAt(null);
            value.setLastUsedTimeStep(null);
            twoFactorRepository.save(value);
        });
        recoveryCodeService.deleteAll(targetUserId);
        refreshTokenService.revokeAllRefreshTokens(targetUserId);
        sendNotice(target, "Two-factor authentication reset",
                "An administrator reset two-factor authentication for your account. Reason: " + reason.trim());
    }

    private void verifyPassword(User user, String password, Long userId, String clientIp) {
        if (!StringUtils.hasText(password) || !StringUtils.hasText(user.getPasswordHash())
                || !passwordEncoder.matches(password, user.getPasswordHash())) {
            failAttempt(userId, clientIp);
        }
    }

    private void verifySecondFactor(UserTwoFactor factor, String code, String clientIp) {
        Long userId = factor.getUser().getId();
        if (StringUtils.hasText(code) && code.length() == 6
                && code.chars().allMatch(character -> character >= '0' && character <= '9')) {
            String secret = encryptionService.decrypt(userId, factor.getEncryptedSecret());
            OptionalLong matchedStep = totpService.verifyCode(secret, code);
            if (matchedStep.isPresent()
                    && (factor.getLastUsedTimeStep() == null
                    || matchedStep.getAsLong() > factor.getLastUsedTimeStep())) {
                factor.setLastUsedTimeStep(matchedStep.getAsLong());
                twoFactorRepository.save(factor);
                rateLimiter.clear(userId, clientIp);
                return;
            }
        } else if (recoveryCodeService.consumeCode(userId, code)) {
            rateLimiter.clear(userId, clientIp);
            return;
        }
        failAttempt(userId, clientIp);
    }

    private void failAttempt(Long userId, String clientIp) {
        int remaining = rateLimiter.recordFailure(userId, clientIp);
        if (remaining == 0) {
            throw new TwoFactorRateLimiter.TwoFactorRateLimitedException();
        }
        throw new TwoFactorVerificationException(remaining);
    }

    private UserTwoFactor lockEnabledFactor(Long userId) {
        UserTwoFactor factor = lockFactor(userId);
        if (!factor.isEnabled() || !StringUtils.hasText(factor.getEncryptedSecret())) {
            throw new TwoFactorVerificationException(0);
        }
        return factor;
    }

    private UserTwoFactor lockFactor(Long userId) {
        return twoFactorRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new BadRequestException("Two-factor setup was not found"));
    }

    private User findUser(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private String requireCurrentSessionId(String currentSessionId) {
        if (!StringUtils.hasText(currentSessionId)) {
            throw new BadRequestException("The current authenticated session could not be identified");
        }
        return currentSessionId;
    }

    private AtomicBoolean sendNotice(User user, String subject, String message) {
        AtomicBoolean sent = new AtomicBoolean(false);
        Runnable send = () -> {
            try {
                mailUtil.buildAndSendMail(subject, senderEmail, user.getEmail(), "email/session_security_notice",
                        List.of(Map.entry("message", message)));
                sent.set(true);
            } catch (MailException | BadRequestException | TemplateEngineException exception) {
                log.warn("Two-factor security notification could not be sent ({})",
                        exception.getClass().getSimpleName());
            }
        };

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
        return sent;
    }

    public record TwoFactorSetup(String otpAuthUri, String qrCodeDataUri, String manualEntryKey) {
    }

    public record EnableResult(List<String> recoveryCodes, AtomicBoolean notificationSent) {
    }

    public record PendingLogin(User user, boolean rememberMe, boolean googleLogin) {
    }
}
