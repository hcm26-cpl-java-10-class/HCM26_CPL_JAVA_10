package com.example.starter_project_2025.system.auth.twofactor;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Objects;

@Service
public class TwoFactorRateLimiter {

    private final TwoFactorAttemptRepository attemptRepository;
    private final int maxAttempts;
    private final long windowSeconds;
    private final Clock clock;

    @Autowired
    public TwoFactorRateLimiter(
            TwoFactorAttemptRepository attemptRepository,
            @Value("${app.security.2fa.rate-limit.max-attempts:5}") int maxAttempts,
            @Value("${app.security.2fa.rate-limit.window-seconds:300}") long windowSeconds
    ) {
        this(attemptRepository, maxAttempts, windowSeconds, Clock.systemUTC());
    }

    TwoFactorRateLimiter(
            TwoFactorAttemptRepository attemptRepository,
            int maxAttempts,
            long windowSeconds,
            Clock clock
    ) {
        if (maxAttempts < 1 || windowSeconds < 1) {
            throw new IllegalArgumentException("Two-factor rate-limit settings must be positive");
        }
        this.attemptRepository = Objects.requireNonNull(attemptRepository);
        this.maxAttempts = maxAttempts;
        this.windowSeconds = windowSeconds;
        this.clock = Objects.requireNonNull(clock);
    }

    @Transactional(readOnly = true)
    public void ensureAllowed(Long userId, String clientIp) {
        if (attemptsRemaining(userId, clientIp) == 0) {
            throw new TwoFactorRateLimitedException();
        }
    }

    @Transactional(readOnly = true)
    public int attemptsRemaining(Long userId, String clientIp) {
        String clientIpHash = hashClientIp(clientIp);
        Instant now = clock.instant();
        return attemptRepository.findByUserIdAndClientIpHash(userId, clientIpHash)
                .filter(attempt -> isWindowActive(attempt, now))
                .map(attempt -> Math.max(0, maxAttempts - attempt.getFailedAttempts()))
                .orElse(maxAttempts);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int recordFailure(Long userId, String clientIp) {
        String clientIpHash = hashClientIp(clientIp);
        Instant now = clock.instant();
        Instant retentionCutoff = now.minus(Duration.ofSeconds(windowSeconds).multipliedBy(2));
        attemptRepository.deleteExpiredBefore(retentionCutoff);

        TwoFactorAttempt attempt = attemptRepository
                .findByUserIdAndClientIpHashForUpdate(userId, clientIpHash)
                .orElseGet(() -> newAttempt(userId, clientIpHash, now));
        if (!isWindowActive(attempt, now)) {
            attempt.setFailedAttempts(0);
            attempt.setWindowStartedAt(now);
        }
        attempt.setFailedAttempts(attempt.getFailedAttempts() + 1);
        attemptRepository.saveAndFlush(attempt);
        return Math.max(0, maxAttempts - attempt.getFailedAttempts());
    }

    @Transactional
    public void clear(Long userId, String clientIp) {
        attemptRepository.deleteByUserIdAndClientIpHash(userId, hashClientIp(clientIp));
    }

    private boolean isWindowActive(TwoFactorAttempt attempt, Instant now) {
        return now.isBefore(attempt.getWindowStartedAt().plusSeconds(windowSeconds));
    }

    private TwoFactorAttempt newAttempt(Long userId, String clientIpHash, Instant now) {
        TwoFactorAttempt attempt = new TwoFactorAttempt();
        attempt.setUserId(userId);
        attempt.setClientIpHash(clientIpHash);
        attempt.setFailedAttempts(0);
        attempt.setWindowStartedAt(now);
        return attempt;
    }

    private String hashClientIp(String clientIp) {
        String normalizedIp = StringUtils.hasText(clientIp) ? clientIp.trim() : "unknown";
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256")
                    .digest(normalizedIp.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable", exception);
        }
    }

    public static class TwoFactorRateLimitedException extends RuntimeException {
        public TwoFactorRateLimitedException() {
            super("Too many invalid two-factor verification attempts");
        }
    }
}
