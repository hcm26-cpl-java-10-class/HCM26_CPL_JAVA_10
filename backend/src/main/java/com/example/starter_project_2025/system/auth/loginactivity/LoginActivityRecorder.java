package com.example.starter_project_2025.system.auth.loginactivity;

import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class LoginActivityRecorder {

    public record FailureRecord(
            Long userId,
            long attemptsInWindow,
            boolean thresholdReached,
            boolean lockWarning,
            int nextLockoutLevel
    ) {
    }

    private static final Duration FAILURE_WINDOW = Duration.ofMinutes(15);

    private final LoginActivityEventRepository eventRepository;
    private final UserRepository userRepository;

    @Value("${app.security.user-anomaly.failure-threshold-15m:5}")
    private long failureThreshold15Minutes;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public FailureRecord recordFailure(String email) {
        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            return new FailureRecord(null, 0, false, false, 0);
        }

        Instant now = Instant.now();
        eventRepository.save(new LoginActivityEvent(
                user.getId(),
                LoginActivityOutcome.FAILURE,
                now
        ));
        long attempts = eventRepository.countByUserIdAndOutcomeAndOccurredAtGreaterThanEqual(
                user.getId(),
                LoginActivityOutcome.FAILURE,
                now.minus(FAILURE_WINDOW)
        );
        boolean accountUnlocked = !Boolean.TRUE.equals(user.getLocked());
        boolean thresholdReached = attempts >= failureThreshold15Minutes && accountUnlocked;
        boolean lockWarning = accountUnlocked
                && attempts == failureThreshold15Minutes - 1
                && !userRepository.findAdminUserIds(List.of(user.getId())).contains(user.getId());
        int nextLockoutLevel = Math.min(user.getFailedLoginLockoutLevel() + 1, 4);
        return new FailureRecord(user.getId(), attempts, thresholdReached, lockWarning, nextLockoutLevel);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordSuccess(Long userId) {
        eventRepository.save(new LoginActivityEvent(
                userId,
                LoginActivityOutcome.SUCCESS,
                Instant.now()
        ));
    }

}
