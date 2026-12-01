package com.example.starter_project_2025.system.auth.twofactor;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TwoFactorRateLimiterTest {

    @Test
    void rateLimiterCanBeConstructedBySpringWithBothConstructorsPresent() {
        try (AnnotationConfigApplicationContext context = new AnnotationConfigApplicationContext()) {
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource(
                    "test", Map.of(
                            "app.security.2fa.rate-limit.max-attempts", "5",
                            "app.security.2fa.rate-limit.window-seconds", "300"
                    )));
            context.registerBean(TwoFactorAttemptRepository.class,
                    () -> mock(TwoFactorAttemptRepository.class));
            context.register(TwoFactorRateLimiter.class);
            context.refresh();

            assertNotNull(context.getBean(TwoFactorRateLimiter.class));
        }
    }

    @Test
    void persistsFailuresAndBlocksAfterConfiguredLimit() {
        Instant now = Instant.parse("2026-04-04T10:00:00Z");
        TwoFactorAttemptRepository repository = mock(TwoFactorAttemptRepository.class);
        TwoFactorAttempt attempt = attempt(0, now);
        when(repository.findByUserIdAndClientIpHashForUpdate(eq(42L), anyString()))
                .thenReturn(Optional.of(attempt));
        when(repository.findByUserIdAndClientIpHash(eq(42L), anyString()))
                .thenReturn(Optional.of(attempt));

        TwoFactorRateLimiter rateLimiter = new TwoFactorRateLimiter(
                repository, 2, 300, Clock.fixed(now, ZoneOffset.UTC));

        assertEquals(1, rateLimiter.recordFailure(42L, "192.0.2.10"));
        assertEquals(0, rateLimiter.recordFailure(42L, "192.0.2.10"));
        assertThrows(TwoFactorRateLimiter.TwoFactorRateLimitedException.class,
                () -> rateLimiter.ensureAllowed(42L, "192.0.2.10"));

        ArgumentCaptor<String> ipHash = ArgumentCaptor.forClass(String.class);
        verify(repository, atLeastOnce())
                .findByUserIdAndClientIpHashForUpdate(eq(42L), ipHash.capture());
        assertNotEquals("192.0.2.10", ipHash.getValue());
        verify(repository, times(2)).saveAndFlush(attempt);
    }

    @Test
    void expiredWindowStartsFreshOnNextFailure() {
        Instant now = Instant.parse("2026-04-04T10:02:00Z");
        TwoFactorAttemptRepository repository = mock(TwoFactorAttemptRepository.class);
        TwoFactorAttempt attempt = attempt(2, now.minusSeconds(61));
        when(repository.findByUserIdAndClientIpHashForUpdate(eq(42L), anyString()))
                .thenReturn(Optional.of(attempt));

        TwoFactorRateLimiter rateLimiter = new TwoFactorRateLimiter(
                repository, 2, 60, Clock.fixed(now, ZoneOffset.UTC));

        assertEquals(2, rateLimiter.attemptsRemaining(42L, "192.0.2.10"));
        assertEquals(1, rateLimiter.recordFailure(42L, "192.0.2.10"));
        assertEquals(1, attempt.getFailedAttempts());
        assertEquals(now, attempt.getWindowStartedAt());
    }

    private TwoFactorAttempt attempt(int failedAttempts, Instant windowStartedAt) {
        TwoFactorAttempt attempt = new TwoFactorAttempt();
        attempt.setUserId(42L);
        attempt.setClientIpHash("hashed-ip");
        attempt.setFailedAttempts(failedAttempts);
        attempt.setWindowStartedAt(windowStartedAt);
        return attempt;
    }
}
