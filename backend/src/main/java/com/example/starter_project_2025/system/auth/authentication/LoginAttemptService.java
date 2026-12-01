package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.system.auth.loginactivity.LoginLockoutEvent;
import com.example.starter_project_2025.system.auth.loginactivity.LoginLockoutEventRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserLockReason;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class LoginAttemptService {

    private final UserRepository userRepository;
    private final LoginLockoutProperties properties;
    private final LoginLockoutEventRepository lockoutEventRepository;

    @Transactional(readOnly = true)
    public long remainingTemporaryLockMinutes(String email) {
        return userRepository.findByEmail(email)
                .filter(user -> !Boolean.TRUE.equals(user.getLocked()))
                .map(user -> remainingMinutes(user.getTemporaryLockedUntil(), Instant.now()))
                .orElse(0L);
    }

    @Transactional
    public long recordFailedAttempt(String email) {
        Optional<User> optionalUser = userRepository.findByEmailForLoginAttempt(email);
        if (optionalUser.isEmpty()) {
            return 0;
        }

        User user = optionalUser.get();
        Instant now = Instant.now();
        if (Boolean.TRUE.equals(user.getLocked())) {
            return 0;
        }

        long remaining = remainingMinutes(user.getTemporaryLockedUntil(), now);
        if (remaining > 0) {
            return remaining;
        }
        user.setTemporaryLockedUntil(null);

        Instant windowStartedAt = user.getFailedLoginWindowStartedAt();
        int attempts = user.getFailedLoginAttempts() == null ? 0 : user.getFailedLoginAttempts();
        if (windowStartedAt == null
                || !windowStartedAt.plus(Duration.ofMinutes(properties.getFailureWindowMinutes())).isAfter(now)) {
            attempts = 0;
            windowStartedAt = now;
        }

        attempts++;
        user.setFailedLoginAttempts(attempts);
        user.setFailedLoginWindowStartedAt(windowStartedAt);

        if (attempts >= properties.getMaxFailedAttempts()) {
            int lockoutCount = user.getFailedLoginLockoutCount() == null
                    ? 1
                    : user.getFailedLoginLockoutCount() + 1;
            user.setFailedLoginLockoutCount(lockoutCount);
            int totalLockouts = user.getFailedLoginLockoutTotal() == null
                    ? Math.max(0, lockoutCount - 1)
                    : user.getFailedLoginLockoutTotal();
            user.setFailedLoginLockoutTotal(totalLockouts + 1);
            lockoutEventRepository.save(new LoginLockoutEvent(user.getId(), now));

            if (lockoutCount >= 4) {
                user.setLocked(true);
                user.setLockReason(UserLockReason.LOGIN_PROTECTION);
                user.setTemporaryLockedUntil(null);
                userRepository.save(user);
                return -1;
            }

            long lockDurationMinutes = switch (lockoutCount) {
                case 1 -> properties.getLockDurationMinutes();
                case 2 -> 60;
                case 3 -> Duration.ofDays(3).toMinutes();
                default -> throw new IllegalStateException("Unsupported login lockout count: " + lockoutCount);
            };
            Instant lockedUntil = now.plus(Duration.ofMinutes(lockDurationMinutes));
            user.setTemporaryLockedUntil(lockedUntil);
            userRepository.save(user);
            return remainingMinutes(lockedUntil, now);
        }

        userRepository.save(user);
        return 0;
    }

    @Transactional
    public long completeSuccessfulLogin(String email) {
        Optional<User> optionalUser = userRepository.findByEmailForLoginAttempt(email);
        if (optionalUser.isEmpty()) {
            return 0;
        }

        User user = optionalUser.get();
        Instant now = Instant.now();
        if (Boolean.TRUE.equals(user.getLocked())) {
            return -1;
        }
        long remaining = remainingMinutes(user.getTemporaryLockedUntil(), now);
        if (remaining > 0) {
            return remaining;
        }

        clearFailedAttempts(user);
        userRepository.save(user);
        return 0;
    }

    private void clearFailedAttempts(User user) {
        user.setFailedLoginAttempts(null);
        user.setFailedLoginWindowStartedAt(null);
        user.setTemporaryLockedUntil(null);
    }

    private long remainingMinutes(Instant lockedUntil, Instant now) {
        if (lockedUntil == null || !lockedUntil.isAfter(now)) {
            return 0;
        }
        long seconds = Duration.between(now, lockedUntil).getSeconds();
        return Math.max(1, (seconds + 59) / 60);
    }
}
