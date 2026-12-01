package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.auth.loginactivity.LoginLockoutEventRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LoginAttemptServiceTest {

    private static final String EMAIL = "user@example.com";

    @Mock
    private UserRepository userRepository;

    @Mock
    private LoginLockoutEventRepository lockoutEventRepository;

    private User user;
    private LoginAttemptService service;

    @BeforeEach
    void setUp() {
        LoginLockoutProperties properties = new LoginLockoutProperties();
        user = new User();
        user.setEmail(EMAIL);
        user.setLocked(false);
        service = new LoginAttemptService(userRepository, properties, lockoutEventRepository);
        lenient().when(userRepository.findByEmailForLoginAttempt(EMAIL)).thenReturn(Optional.of(user));
        lenient().when(userRepository.findByEmail(EMAIL)).thenReturn(Optional.of(user));
    }

    @Test
    void locksOnFifthFailedAttempt() {
        for (int attempt = 1; attempt < 5; attempt++) {
            assertEquals(0, service.recordFailedAttempt(EMAIL));
        }

        long remainingMinutes = service.recordFailedAttempt(EMAIL);

        assertEquals(5, user.getFailedLoginAttempts());
        assertNotNull(user.getFailedLoginWindowStartedAt());
        assertTrue(remainingMinutes > 0);
        assertTrue(user.getTemporaryLockedUntil().isAfter(Instant.now()));
        verify(lockoutEventRepository).save(any());
    }

    @Test
    void activeTemporaryLockRejectsWithoutExtendingIt() {
        Instant lockedUntil = Instant.now().plus(Duration.ofMinutes(10));
        user.setTemporaryLockedUntil(lockedUntil);
        user.setFailedLoginAttempts(5);

        long remainingMinutes = service.recordFailedAttempt(EMAIL);

        assertTrue(remainingMinutes > 0);
        assertEquals(lockedUntil, user.getTemporaryLockedUntil());
        assertEquals(5, user.getFailedLoginAttempts());
        verify(userRepository, never()).save(user);
    }

    @Test
    void successfulLoginClearsFailuresAndExpiredLock() {
        user.setFailedLoginLockoutCount(2);
        user.setFailedLoginAttempts(4);
        user.setFailedLoginWindowStartedAt(Instant.now().minus(Duration.ofMinutes(1)));
        user.setTemporaryLockedUntil(Instant.now().minusSeconds(1));

        assertEquals(0, service.completeSuccessfulLogin(EMAIL));

        assertNull(user.getFailedLoginAttempts());
        assertNull(user.getFailedLoginWindowStartedAt());
        assertNull(user.getTemporaryLockedUntil());
        assertEquals(2, user.getFailedLoginLockoutCount());
        verify(userRepository).save(user);
    }

    @Test
    void expiredFailureWindowStartsAgainAtOne() {
        user.setFailedLoginAttempts(4);
        user.setFailedLoginWindowStartedAt(Instant.now().minus(Duration.ofMinutes(16)));
        user.setTemporaryLockedUntil(Instant.now().minusSeconds(1));

        assertEquals(0, service.recordFailedAttempt(EMAIL));

        assertEquals(1, user.getFailedLoginAttempts());
        assertTrue(user.getFailedLoginWindowStartedAt().isAfter(Instant.now().minusSeconds(5)));
        assertNull(user.getTemporaryLockedUntil());
    }

    @Test
    void nonexistentEmailIsNotCounted() {
        when(userRepository.findByEmailForLoginAttempt("missing@example.com")).thenReturn(Optional.empty());

        assertEquals(0, service.recordFailedAttempt("missing@example.com"));

        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void adminLockedAccountDoesNotUseTemporaryCounter() {
        user.setLocked(true);

        assertEquals(0, service.recordFailedAttempt(EMAIL));

        assertNull(user.getFailedLoginAttempts());
        assertNull(user.getTemporaryLockedUntil());
        verify(userRepository, never()).save(user);
    }

    @Test
    void expiredTemporaryLockNoLongerBlocksLogin() {
        user.setTemporaryLockedUntil(Instant.now().minusSeconds(1));

        assertEquals(0, service.remainingTemporaryLockMinutes(EMAIL));
    }

    @Test
    void successfulLoginDoesNotClearOrBypassPermanentAdminLock() {
        user.setLocked(true);
        user.setFailedLoginAttempts(4);
        user.setFailedLoginLockoutCount(1);
        user.setTemporaryLockedUntil(Instant.now().plus(Duration.ofMinutes(5)));

        assertEquals(-1, service.completeSuccessfulLogin(EMAIL));

        assertTrue(user.getLocked());
        assertEquals(4, user.getFailedLoginAttempts());
        assertNotNull(user.getTemporaryLockedUntil());
        assertEquals(1, user.getFailedLoginLockoutCount());
    }

    @Test
    void secondLockoutLastsOneHour() {
        user.setFailedLoginLockoutCount(1);

        for (int attempt = 1; attempt < 5; attempt++) {
            assertEquals(0, service.recordFailedAttempt(EMAIL));
        }

        assertEquals(60, service.recordFailedAttempt(EMAIL));
        assertEquals(2, user.getFailedLoginLockoutCount());
    }

    @Test
    void thirdLockoutLastsThreeDays() {
        user.setFailedLoginLockoutCount(2);
        user.setFailedLoginLockoutTotal(4);

        for (int attempt = 1; attempt < 5; attempt++) {
            assertEquals(0, service.recordFailedAttempt(EMAIL));
        }

        assertEquals(Duration.ofDays(3).toMinutes(), service.recordFailedAttempt(EMAIL));
        assertEquals(3, user.getFailedLoginLockoutCount());
        assertEquals(5, user.getFailedLoginLockoutTotal());
    }

    @Test
    void fourthLockoutPermanentlyLocksAccountUntilAdminUnlocks() {
        user.setFailedLoginLockoutCount(3);

        for (int attempt = 1; attempt < 5; attempt++) {
            assertEquals(0, service.recordFailedAttempt(EMAIL));
        }

        assertEquals(-1, service.recordFailedAttempt(EMAIL));
        assertTrue(user.getLocked());
        assertNull(user.getTemporaryLockedUntil());
        assertEquals(4, user.getFailedLoginLockoutCount());
        verify(lockoutEventRepository).save(any());
    }
}
