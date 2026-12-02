package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.system.auth.authentication.dto.request.LoginRequest;
import com.example.starter_project_2025.system.auth.audit.AuthAuditService;
import com.example.starter_project_2025.system.audit.AuditLogService;
import com.example.starter_project_2025.system.audit.guard.SecurityAlertService;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityRecorder;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserLockReason;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.rbac.useranomaly.UserAnomalyDetectionService;
import com.example.starter_project_2025.system.rbac.useranomaly.SessionAnomalyService;
import com.example.starter_project_2025.system.auth.twofactor.TwoFactorService;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import java.time.Instant;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AuthServiceLoginLockoutTest {

    private static final String EMAIL = "user@example.com";

    private AuthenticationManager authenticationManager;
    private LoginActivityRecorder loginActivityRecorder;
    private UserAnomalyDetectionService anomalyDetectionService;
    private AuthAuditService authAuditService;
    private AuditLogService auditLogService;
    private SecurityAlertService securityAlertService;
    private AuthServiceImpl authService;

    @BeforeEach
    void setUp() {
        authenticationManager = mock(AuthenticationManager.class);
        loginActivityRecorder = mock(LoginActivityRecorder.class);
        anomalyDetectionService = mock(UserAnomalyDetectionService.class);
        authAuditService = mock(AuthAuditService.class);
        auditLogService = mock(AuditLogService.class);
        securityAlertService = mock(SecurityAlertService.class);
        authService = new AuthServiceImpl(
                authenticationManager,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                loginActivityRecorder,
                anomalyDetectionService,
                mock(SessionAnomalyService.class),
                mock(TwoFactorService.class),
                authAuditService,
                auditLogService,
                securityAlertService
        );
    }

    @Test
    void wrongPasswordRecordsFailureAndReturnsGenericMessage() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("provider detail"));
        when(loginActivityRecorder.recordFailure(EMAIL))
                .thenReturn(new LoginActivityRecorder.FailureRecord(7L, 1, false, false, 1));

        BadCredentialsException exception = assertThrows(
                BadCredentialsException.class,
                () -> authService.login(loginRequest())
        );

        assertEquals("Email hoặc mật khẩu không chính xác", exception.getMessage());
        verify(loginActivityRecorder).recordFailure(EMAIL);
        verifyNoInteractions(anomalyDetectionService);
    }

    @Test
    void warnsOnTheFailureImmediatelyBeforeLockoutThreshold() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("provider detail"));
        when(loginActivityRecorder.recordFailure(EMAIL))
                .thenReturn(new LoginActivityRecorder.FailureRecord(7L, 4, false, true, 2));

        BadCredentialsException exception = assertThrows(
                BadCredentialsException.class,
                () -> authService.login(loginRequest())
        );

        assertEquals(
                "Incorrect email or password. One more failed login attempt will lock your account for 1 hour.",
                exception.getMessage());
    }

    @Test
    void escalatesRepeatedFailuresThroughAnomalyService() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("provider detail"));
        when(loginActivityRecorder.recordFailure(EMAIL))
                .thenReturn(new LoginActivityRecorder.FailureRecord(7L, 5, true, false, 2));
        when(anomalyDetectionService.lockAfterRepeatedFailures(7L))
                .thenReturn(new UserAnomalyDetectionService.LockoutResult(
                        true, 2, Instant.now(), Instant.now().plusSeconds(3600)));

        LockedException exception = assertThrows(
                LockedException.class,
                () -> authService.login(loginRequest())
        );

        assertEquals(
                "Account locked after repeated failed login attempts for 1 hour.",
                exception.getMessage());
        verify(anomalyDetectionService).lockAfterRepeatedFailures(7L);
    }

    @Test
    void unknownEmailUsesTheGenericFailureMessageWithoutLockout() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new UsernameNotFoundException("User not found"));
        when(loginActivityRecorder.recordFailure(EMAIL))
                .thenReturn(new LoginActivityRecorder.FailureRecord(null, 0, false, false, 0));

        BadCredentialsException exception = assertThrows(
                BadCredentialsException.class,
                () -> authService.login(loginRequest())
        );

        assertEquals("Email hoặc mật khẩu không chính xác", exception.getMessage());
        verifyNoInteractions(anomalyDetectionService);
    }

    @Test
    void existingLockedAccountIsNotCountedAsAnotherBadPassword() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new LockedException("User account is locked"));

        assertThrows(LockedException.class, () -> authService.login(loginRequest()));

        verifyNoInteractions(loginActivityRecorder, anomalyDetectionService);
    }

    @Test
    void activeTemporaryLockReturnsRemainingDurationMessageWithoutCountingFailure() {
        UserRepository userRepository = mock(UserRepository.class);
        User user = User.builder()
                .email(EMAIL)
                .locked(true)
                .lockSource(User.LockSource.LOGIN_PROTECTION)
                .lockedUntil(Instant.now().plusSeconds(14 * 60))
                .build();
        when(userRepository.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        AuthServiceImpl serviceWithRepo = new AuthServiceImpl(
                authenticationManager,
                null,
                null,
                null,
                null,
                null,
                userRepository,
                null,
                null,
                null,
                loginActivityRecorder,
                anomalyDetectionService,
                mock(SessionAnomalyService.class),
                mock(TwoFactorService.class),
                mock(AuthAuditService.class),
                mock(AuditLogService.class),
                mock(SecurityAlertService.class)
        );

        LockedException exception = assertThrows(
                LockedException.class,
                () -> serviceWithRepo.login(loginRequest())
        );

        assertTrue(exception.getMessage().contains("temporarily locked"));
        assertTrue(exception.getMessage().contains("minute"));
        verifyNoInteractions(authenticationManager, loginActivityRecorder, anomalyDetectionService);
    }

    @Test
    void expiredTemporaryLockUnlocksImmediatelyOnLoginAttempt() {
        UserRepository userRepository = mock(UserRepository.class);
        User user = User.builder()
                .email(EMAIL)
                .locked(true)
                .lockSource(User.LockSource.LOGIN_PROTECTION)
                .lockReason(UserLockReason.LOGIN_PROTECTION)
                .lockedUntil(Instant.now().minusSeconds(5))
                .failedLoginLockoutLevel(1)
                .build();
        when(userRepository.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("provider detail"));
        when(loginActivityRecorder.recordFailure(EMAIL))
                .thenReturn(new LoginActivityRecorder.FailureRecord(7L, 1, false, false, 2));
        AuthServiceImpl serviceWithRepo = new AuthServiceImpl(
                authenticationManager,
                null,
                null,
                null,
                null,
                null,
                userRepository,
                null,
                null,
                null,
                loginActivityRecorder,
                anomalyDetectionService,
                mock(SessionAnomalyService.class),
                mock(TwoFactorService.class),
                mock(AuthAuditService.class),
                mock(AuditLogService.class),
                mock(SecurityAlertService.class)
        );

        assertThrows(BadCredentialsException.class, () -> serviceWithRepo.login(loginRequest()));

        assertFalse(user.getLocked());
        assertNull(user.getLockedUntil());
        assertNull(user.getLockSource());
        assertNull(user.getLockReason());
        assertNotNull(user.getLoginFailureResetAt());
        assertEquals(1, user.getFailedLoginLockoutLevel());
        verify(userRepository).save(user);
    }

    @Test
    void permanentLoginProtectionLockRequiresAdminUnlockMessage() {
        UserRepository userRepository = mock(UserRepository.class);
        User user = User.builder()
                .email(EMAIL)
                .locked(true)
                .lockSource(User.LockSource.LOGIN_PROTECTION)
                .lockedUntil(null)
                .failedLoginLockoutLevel(4)
                .build();
        when(userRepository.findByEmailIgnoreCase(EMAIL)).thenReturn(Optional.of(user));
        AuthServiceImpl serviceWithRepo = new AuthServiceImpl(
                authenticationManager,
                null,
                null,
                null,
                null,
                null,
                userRepository,
                null,
                null,
                null,
                loginActivityRecorder,
                anomalyDetectionService,
                mock(SessionAnomalyService.class),
                mock(TwoFactorService.class),
                mock(AuthAuditService.class),
                mock(AuditLogService.class),
                mock(SecurityAlertService.class)
        );

        LockedException exception = assertThrows(
                LockedException.class,
                () -> serviceWithRepo.login(loginRequest())
        );

        assertTrue(exception.getMessage().contains("until an administrator unlocks it"));
        verifyNoInteractions(authenticationManager, loginActivityRecorder, anomalyDetectionService);
    }

    private LoginRequest loginRequest() {
        return LoginRequest.builder()
                .email(EMAIL)
                .password("wrong-password")
                .build();
    }
}
