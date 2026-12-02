package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserDetailsServiceImpl;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.audit.AuditAction;
import com.example.starter_project_2025.system.audit.AuditLogService;
import com.example.starter_project_2025.system.audit.guard.SecurityAlertService;
import com.example.starter_project_2025.system.auth.audit.AuthAuditAction;
import com.example.starter_project_2025.system.auth.audit.AuthAuditService;
import com.example.starter_project_2025.system.auth.authentication.dto.request.ChangePasswordRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.LoginRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.RegisterRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.ResetPasswordRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.TokenRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.response.AuthenticationResponse;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityRecorder;
import com.example.starter_project_2025.system.auth.token.onetime.OneTimeToken;
import com.example.starter_project_2025.system.auth.util.PasswordPolicy;
import com.example.starter_project_2025.system.auth.token.onetime.OneTimeTokenService;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshToken;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.auth.twofactor.TwoFactorService;
import com.example.starter_project_2025.system.auth.verify.VerificationService;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserLockReason;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.rbac.useranomaly.UserAnomalyDetectionService;
import com.example.starter_project_2025.system.rbac.useranomaly.SessionAnomalyService;
import jakarta.transaction.Transactional;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.beans.factory.annotation.Value;
import lombok.experimental.NonFinal;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AuthServiceImpl implements AuthService {

    AuthenticationManager authenticationManager;
    UserDetailsServiceImpl userDetailsService;
    VerificationService verificationService;
    RefreshTokenService refreshTokenService;
    OneTimeTokenService oneTimeTokenService;
    AuthMapper authMapper;
    UserRepository userRepository;
    RoleRepository roleRepository;
    TenantRepository tenantRepository;
    PasswordEncoder passwordEncoder;
    LoginActivityRecorder loginActivityRecorder;
    UserAnomalyDetectionService userAnomalyDetectionService;
    SessionAnomalyService sessionAnomalyService;
    TwoFactorService twoFactorService;
    AuthAuditService authAuditService;
    AuditLogService auditLogService;
    SecurityAlertService securityAlertService;

    @NonFinal
    @Value("${app.auth.sso.jit-provisioning-enabled:true}")
    boolean ssoJitProvisioningEnabled;

    @Override
    public AuthenticationResponse login(LoginRequest request) {
        return login(request, null, null, null);
    }

    @Override
    public AuthenticationResponse login(
            LoginRequest request,
            String ipAddress,
            String userAgent,
            String deviceId
    ) {
        if (StringUtils.hasText(request.email())) {
            userRepository.findByEmailIgnoreCase(request.email().trim())
                    .ifPresent(user -> ensureAccountNotLocked(user, Instant.now()));
        }

        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(
                            request.email(),
                            request.password()
                    )
            );
        } catch (BadCredentialsException | UsernameNotFoundException exception) {
            authAuditService.record(null, null, request.email(), null,
                    AuthAuditAction.LOGIN_FAILED, ipAddress, userAgent, exception.getClass().getSimpleName());
            auditLogService.logLoginFailure(request.email(), UUID.randomUUID().toString());
            LoginActivityRecorder.FailureRecord failure = recordFailedLogin(request.email());
            if (failure != null && failure.thresholdReached() && failure.userId() != null) {
                UserAnomalyDetectionService.LockoutResult lockout =
                        userAnomalyDetectionService.lockAfterRepeatedFailures(failure.userId());
                if (lockout.locked()) {
                    throw new LockedException("Account locked after repeated failed login attempts "
                            + lockoutExpiryMessage(lockout.escalationLevel()));
                }
            } else if (failure != null && failure.lockWarning()) {
                throw new BadCredentialsException(
                        "Incorrect email or password. One more failed login attempt will lock your account "
                                + lockoutExpiryMessage(failure.nextLockoutLevel()));
            }
            throw new BadCredentialsException("Email hoặc mật khẩu không chính xác");
        } catch (LockedException exception) {
            securityAlertService.raiseBlockedAttempt(request.email(), ipAddress, "/api/auth/login");
            authAuditService.record(null, null, request.email(), null,
                    AuthAuditAction.LOGIN_FAILED, ipAddress, userAgent, "Account is locked");
            auditLogService.logLoginFailure(request.email(), UUID.randomUUID().toString());
            throw exception;
        }

        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        User user = principal.getUser();
        ensureUserAndTenantActive(user, ipAddress, userAgent, AuthAuditAction.LOGIN_FAILED);
        if (twoFactorService.isEnabled(user.getId())) {
            return twoFactorChallenge(user, false, false);
        }

        securityAlertService.checkLogin(user, ipAddress);

        refreshTokenService.revokeAllRefreshTokens(user.getId());

        String accessToken = refreshTokenService.generateAccessToken(authentication);
        String refreshToken = refreshTokenService.createRefreshToken(user, ipAddress, userAgent, deviceId);
        recordLoginActivity("success", () -> loginActivityRecorder.recordSuccess(user.getId()));
        recordSuccessfulLogin(user.getId(), deviceId, userAgent);
        authAuditService.record(user.getTenantId(), user.getId(), user.getEmail(), user.getId(),
                AuthAuditAction.LOGIN_SUCCESS, ipAddress, userAgent, null);
        auditLogService.log("LOGIN", "AUTH", String.valueOf(user.getId()),
                null, null, UUID.randomUUID().toString(), "SUCCESS");

        return buildAuthResponse(principal, accessToken, refreshToken);
    }

    private void recordLoginActivity(String outcome, Runnable record) {
        try {
            record.run();
        } catch (DataAccessException exception) {
            log.error("Could not persist {} login activity event", outcome, exception);
        }
    }

    private LoginActivityRecorder.FailureRecord recordFailedLogin(String email) {
        try {
            return loginActivityRecorder.recordFailure(email);
        } catch (DataAccessException exception) {
            log.error("Could not persist failed login activity event", exception);
            return null;
        }
    }

    private String lockoutExpiryMessage(int escalationLevel) {
        String duration = switch (escalationLevel) {
            case 1 -> "15 minutes";
            case 2 -> "1 hour";
            case 3 -> "5 days";
            default -> null;
        };
        return duration == null
                ? "until an administrator unlocks it."
                : "for " + duration + ".";
    }

    private void ensureAccountNotLocked(User user, Instant now) {
        if (!Boolean.TRUE.equals(user.getLocked())) {
            return;
        }

        Instant lockedUntil = user.getLockedUntil();
        if (lockedUntil != null && !lockedUntil.isAfter(now)) {
            user.setLocked(false);
            user.setLockedUntil(null);
            user.setLockSource(null);
            user.setLockReason(null);
            user.setLoginFailureResetAt(now);
            userRepository.save(user);
            return;
        }

        if (lockedUntil != null) {
            String remaining = formatRemainingDuration(Duration.between(now, lockedUntil));
            throw new LockedException(
                    "Account is temporarily locked due to repeated failed login attempts. "
                            + "Please try again in " + remaining + ", or contact an administrator to unlock it."
            );
        }

        if (user.getLockSource() == User.LockSource.LOGIN_PROTECTION
                || user.getLockReason() == UserLockReason.LOGIN_PROTECTION) {
            throw new LockedException(
                    "Account locked after repeated failed login attempts until an administrator unlocks it."
            );
        }
        throw new LockedException("Account is locked. Please contact an administrator to unlock it.");
    }

    private String formatRemainingDuration(Duration remaining) {
        long totalMinutes = Math.max(1L, (remaining.getSeconds() + 59L) / 60L);
        if (totalMinutes < 60L) {
            return totalMinutes == 1L ? "1 minute" : totalMinutes + " minutes";
        }
        long totalHours = (totalMinutes + 59L) / 60L;
        if (totalHours < 24L) {
            return totalHours == 1L ? "1 hour" : totalHours + " hours";
        }
        long totalDays = (totalHours + 23L) / 24L;
        return totalDays == 1L ? "1 day" : totalDays + " days";
    }

    private void recordSuccessfulLogin(Long userId, String deviceId, String userAgent) {
        try {
            sessionAnomalyService.recordSuccessfulLogin(userId, deviceId, userAgent);
        } catch (RuntimeException exception) {
            log.error("Could not record successful login device for userId={}", userId, exception);
        }
    }

    @Override
    @Transactional
    public AuthenticationResponse loginWithGoogle(String email, String firstName, String lastName) {
        return loginWithGoogle(email, firstName, lastName, null, null, null);
    }

    @Override
    @Transactional
    public AuthenticationResponse loginWithGoogle(
            String email,
            String firstName,
            String lastName,
            String ipAddress,
            String userAgent,
            String deviceId
    ) {
        if (!StringUtils.hasText(email)) {
            throw new BadRequestException("Google account email is required");
        }

        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null) {
            if (!ssoJitProvisioningEnabled) {
                authAuditService.record(null, null, email, null,
                        AuthAuditAction.LOGIN_GOOGLE_FAILED, ipAddress, userAgent, "JIT provisioning disabled");
                throw new DisabledException(
                        "Account does not exist and automatic SSO provisioning is disabled");
            }
            user = createGoogleUser(email, firstName, lastName);
        }

        ensureUserAndTenantActive(user, ipAddress, userAgent, AuthAuditAction.LOGIN_GOOGLE_FAILED);

        user = updateUserFromGoogleProfile(user, firstName, lastName);

        if (twoFactorService.isEnabled(user.getId())) {
            return twoFactorChallenge(user, true, true);
        }

        securityAlertService.checkLogin(user, ipAddress);

        refreshTokenService.revokeAllRefreshTokens(user.getId());

        UserPrincipal principal = UserPrincipal.fromUser(user);
        Authentication authentication = new UsernamePasswordAuthenticationToken(
                principal,
                null,
                principal.getAuthorities()
        );

        String accessToken = refreshTokenService.generateAccessToken(authentication);
        String refreshToken = refreshTokenService.createRefreshToken(user, ipAddress, userAgent, deviceId);
        authAuditService.record(user.getTenantId(), user.getId(), user.getEmail(), user.getId(),
                AuthAuditAction.LOGIN_GOOGLE_SUCCESS, ipAddress, userAgent, null);
        auditLogService.log("LOGIN", "AUTH", String.valueOf(user.getId()),
                null, null, UUID.randomUUID().toString(), "SUCCESS");

        return buildAuthResponse(principal, accessToken, refreshToken);
    }

    @Override
    @Transactional
    public AuthenticationResponse verifyTwoFactorLogin(
            String preAuthToken,
            String code,
            String ipAddress,
            String userAgent,
            String deviceId
    ) {
        TwoFactorService.PendingLogin pendingLogin =
                twoFactorService.verifyLogin(preAuthToken, code, ipAddress);
        User user = pendingLogin.user();
        if (Boolean.TRUE.equals(user.getLocked())) {
            throw new LockedException("Account is locked");
        }

        UserPrincipal principal = UserPrincipal.fromUser(user);
        Authentication authentication = new UsernamePasswordAuthenticationToken(
                principal,
                null,
                principal.getAuthorities()
        );
        refreshTokenService.revokeAllRefreshTokens(user.getId());
        String accessToken = refreshTokenService.generateAccessToken(authentication);
        String refreshToken = refreshTokenService.createRefreshToken(user, ipAddress, userAgent, deviceId);
        recordLoginActivity("success", () -> loginActivityRecorder.recordSuccess(user.getId()));
        recordSuccessfulLogin(user.getId(), deviceId, userAgent);
        securityAlertService.checkLogin(user, ipAddress);
        authAuditService.record(user.getTenantId(), user.getId(), user.getEmail(), user.getId(),
                AuthAuditAction.LOGIN_SUCCESS, ipAddress, userAgent, "two-factor");
        auditLogService.log("LOGIN", "AUTH", String.valueOf(user.getId()),
                null, null, UUID.randomUUID().toString(), "SUCCESS");

        return buildAuthResponse(principal, accessToken, refreshToken);
    }

    private void ensureUserAndTenantActive(
            User user,
            String ipAddress,
            String userAgent,
            AuthAuditAction failAction
    ) {
        if (user.hasActiveLock()) {
            authAuditService.record(user.getTenantId(), user.getId(), user.getEmail(), user.getId(),
                    failAction, ipAddress, userAgent, "Account is locked");
            securityAlertService.raiseBlockedAttempt(user.getEmail(), ipAddress, "/api/auth");
            throw new LockedException("Account is locked");
        }
        if (!Boolean.TRUE.equals(user.getIsActive())) {
            authAuditService.record(user.getTenantId(), user.getId(), user.getEmail(), user.getId(),
                    failAction, ipAddress, userAgent, "Account is not active");
            throw new DisabledException("Account is deactivated or not active");
        }
        if (!isTenantActive(user)) {
            authAuditService.record(user.getTenantId(), user.getId(), user.getEmail(), user.getId(),
                    failAction, ipAddress, userAgent, "Tenant is inactive");
            throw new DisabledException("Organization tenant is currently inactive");
        }
    }

    private boolean isTenantActive(User user) {
        if (user.getTenantId() == null) {
            return true;
        }
        return tenantRepository.findById(user.getTenantId())
                .map(Tenant::getActive)
                .map(Boolean.TRUE::equals)
                .orElse(true);
    }

    private AuthenticationResponse twoFactorChallenge(User user, boolean rememberMe, boolean googleLogin) {
        return AuthenticationResponse.builder()
                .twoFactorRequired(true)
                .preAuthToken(twoFactorService.createPreAuthToken(user, rememberMe, googleLogin))
                .build();
    }

    @Override
    @Transactional
    public void register(RegisterRequest request) {

        if (userRepository.existsByEmail(request.email())) {
            throw new BadRequestException("Email already exists");
        }

        User user = authMapper.toEntity(request);

        user.setPasswordHash(passwordEncoder.encode(request.password()));

        user.setIsActive(false);

        user.getRoles().add(getDefaultStudentRole());

        userRepository.save(user);

        verificationService.sendEmailVerification(user.getEmail());
        auditLogService.logEventAs(user.getId(), user.getEmail(), AuditAction.REGISTER,
                "USER", String.valueOf(user.getId()), null, null);
    }

    @Override
    @Transactional
    public AuthenticationResponse refresh(TokenRequest request) {

        RefreshToken refreshToken = refreshTokenService.verifyRefreshToken(request.token());

        User user = refreshToken.getUser();

        if (user.hasActiveLock()) {
            refreshTokenService.revokeAllRefreshTokens(user.getId());
        }
        ensureUserAndTenantActive(user, null, null, AuthAuditAction.REFRESH_FAILED);

        UserDetails userDetails = userDetailsService.loadUserByUsername(user.getEmail());

        Authentication authentication = new UsernamePasswordAuthenticationToken(
                userDetails, null, userDetails.getAuthorities()
        );

        String newAccessToken = refreshTokenService.generateAccessToken(authentication);

        String newRefreshToken = refreshTokenService.rotateRefreshToken(refreshToken);

        if (userDetails instanceof UserPrincipal principal) {
            return buildAuthResponse(principal, newAccessToken, newRefreshToken);
        }

        Set<String> roles = resolveRoles(user);
        Set<String> permissions = resolvePermissions(user);
        Map<String, Set<String>> rolePermissions = resolveRolePermissions(user, roles);

        return AuthenticationResponse.builder()
            .accessToken(newAccessToken)
            .refreshToken(newRefreshToken)
            .email(user.getEmail())
            .firstName(user.getFirstName())
            .lastName(java.util.Objects.toString(user.getLastName(), ""))
            .role(roles.stream().findFirst().orElse(null))
            .roles(roles)
            .permissions(permissions)
            .rolePermissions(rolePermissions)
            .mustChangePassword(Boolean.TRUE.equals(user.getMustChangePassword()))
            .build();
    }

    @Override
    public void logout(TokenRequest request) {
        refreshTokenService.revokeRefreshToken(request.token());
        auditLogService.logEvent("LOGOUT", "AUTH", null, null, null);
    }

    @Override
    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        OneTimeToken resetToken = oneTimeTokenService.verifyOneTimeToken(
                request.token(), OneTimeToken.TokenType.RESET_PASSWORD
        );

        User user = resetToken.getUser();

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        userRepository.save(user);

        refreshTokenService.revokeAllRefreshTokens(user.getId());

        oneTimeTokenService.markUsed(resetToken);
        auditLogService.logEventAs(user.getId(), user.getEmail(), AuditAction.RESET_PASSWORD,
                "USER", String.valueOf(user.getId()), null, null);
    }

    @Override
    @Transactional
    public void changePassword(Long userId, ChangePasswordRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BadRequestException("User not found"));

        if (request == null
                || !StringUtils.hasText(request.currentPassword())
                || !StringUtils.hasText(request.newPassword())) {
            throw new BadRequestException("Current password and new password are required");
        }
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }
        String weak = PasswordPolicy.validate(request.newPassword());
        if (weak != null) {
            throw new BadRequestException(weak);
        }
        if (request.newPassword().equals(request.currentPassword())) {
            throw new BadRequestException("New password must be different from the current password");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        userRepository.save(user);
        auditLogService.logEventAs(user.getId(), user.getEmail(), AuditAction.CHANGE_PASSWORD,
                "USER", String.valueOf(user.getId()), null, null);
    }

    @Override
    @Transactional
    public void adminRevokeUserSessions(
            Long adminUserId,
            String adminEmail,
            Long targetUserId,
            String ipAddress,
            String userAgent
    ) {
        User target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        refreshTokenService.revokeAllRefreshTokens(targetUserId, "ADMIN_REVOKED");
        authAuditService.record(target.getTenantId(), adminUserId, adminEmail, targetUserId,
                AuthAuditAction.ADMIN_SESSIONS_REVOKED, ipAddress, userAgent,
                "targetEmail=" + target.getEmail());
    }

    private User createGoogleUser(String email, String firstName, String lastName) {
        User user = User.builder()
                .email(email)
                .passwordHash(passwordEncoder.encode(UUID.randomUUID().toString()))
                .firstName(resolveFirstName(firstName, email))
                .lastName(resolveLastName(lastName))
                .isActive(true)
                .build();

        user.getRoles().add(getDefaultStudentRole());

        return userRepository.save(user);
    }

    private User updateUserFromGoogleProfile(User user, String firstName, String lastName) {
        boolean shouldUpdate = false;

        if (!Boolean.TRUE.equals(user.getIsActive())) {
            user.setIsActive(true);
            shouldUpdate = true;
        }

        if (!StringUtils.hasText(user.getFirstName())) {
            user.setFirstName(resolveFirstName(firstName, user.getEmail()));
            shouldUpdate = true;
        }

        if (!StringUtils.hasText(user.getLastName()) && StringUtils.hasText(lastName)) {
            user.setLastName(resolveLastName(lastName));
            shouldUpdate = true;
        }

        if (user.getRoles() == null || user.getRoles().isEmpty()) {
            user.getRoles().add(getDefaultStudentRole());
            shouldUpdate = true;
        }

        if (!shouldUpdate) {
            return user;
        }

        return userRepository.save(user);
    }

    private Role getDefaultStudentRole() {
        return roleRepository.findByName("STUDENT")
                .orElseThrow(() -> new BadRequestException("Default role STUDENT not found"));
    }

    private String resolveFirstName(String firstName, String email) {
        if (StringUtils.hasText(firstName)) {
            return firstName.trim();
        }

        if (StringUtils.hasText(email) && email.contains("@")) {
            return email.substring(0, email.indexOf('@'));
        }

        return "GoogleUser";
    }

    private String resolveLastName(String lastName) {
        if (StringUtils.hasText(lastName)) {
            return lastName.trim();
        }

        return null;
    }

    private AuthenticationResponse buildAuthResponse(
            UserPrincipal principal,
            String accessToken,
            String refreshToken
    ) {
        User user = principal.getUser();
        Set<String> roles = resolveRoles(user);
        Set<String> permissions = resolvePermissions(user);
        Map<String, Set<String>> rolePermissions = resolveRolePermissions(user, roles);

        return AuthenticationResponse.builder()
                .accessToken(accessToken)
                .refreshToken(refreshToken)
                .email(user.getEmail())
                .firstName(user.getFirstName())
                .lastName(java.util.Objects.toString(user.getLastName(), ""))
                .role(roles.stream().findFirst().orElse(null))
                .roles(roles)
                .permissions(permissions)
                .rolePermissions(rolePermissions)
                .mustChangePassword(Boolean.TRUE.equals(user.getMustChangePassword()))
                .build();
    }

    private Set<String> resolveRoles(User user) {
        if (user.getRoles() == null || user.getRoles().isEmpty()) {
            return new LinkedHashSet<>();
        }

        return user.getRoles().stream()
                .map(Role::getName)
                .filter(StringUtils::hasText)
                .map(this::normalizeRoleName)
                .sorted()
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private Set<String> resolvePermissions(User user) {
        if (user.getRoles() == null || user.getRoles().isEmpty()) {
            return new LinkedHashSet<>();
        }

        return user.getRoles().stream()
                .filter(role -> role.getPermissions() != null)
                .flatMap(role -> role.getPermissions().stream())
                .map(permission -> permission.getName())
                .filter(StringUtils::hasText)
                .map(String::trim)
                .sorted()
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private Map<String, Set<String>> resolveRolePermissions(User user, Set<String> sortedRoles) {
        Map<String, Set<String>> rolePermissions = new LinkedHashMap<>();

        if (user.getRoles() != null) {
            Map<String, Role> rolesByName = user.getRoles().stream()
                    .filter(role -> StringUtils.hasText(role.getName()))
                    .collect(Collectors.toMap(
                            role -> normalizeRoleName(role.getName()),
                            role -> role,
                            (first, second) -> first,
                            LinkedHashMap::new
                    ));

            for (String roleName : sortedRoles) {
                Role role = rolesByName.get(roleName);
                if (role != null) {
                    rolePermissions.put(roleName, mapRolePermissions(role));
                }
            }
        }

        if (sortedRoles.contains("ADMIN")) {
            includePreviewRolePermissions(rolePermissions, "STUDENT");
            includePreviewRolePermissions(rolePermissions, "TEACHER");
        }

        return rolePermissions;
    }

    private void includePreviewRolePermissions(Map<String, Set<String>> rolePermissions, String roleName) {
        if (rolePermissions.containsKey(roleName)) {
            return;
        }

        roleRepository.findByName(roleName)
                .ifPresent(role -> rolePermissions.put(roleName, mapRolePermissions(role)));
    }

    private Set<String> mapRolePermissions(Role role) {
        if (role.getPermissions() == null || role.getPermissions().isEmpty()) {
            return new LinkedHashSet<>();
        }

        return role.getPermissions().stream()
                .map(permission -> permission.getName())
                .filter(StringUtils::hasText)
                .map(String::trim)
                .sorted()
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    private String normalizeRoleName(String roleName) {
        return roleName.trim().toUpperCase();
    }
}
