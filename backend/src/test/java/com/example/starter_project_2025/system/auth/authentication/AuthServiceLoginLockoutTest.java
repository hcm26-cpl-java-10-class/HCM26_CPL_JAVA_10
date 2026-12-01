package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.system.auth.authentication.dto.request.LoginRequest;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityRecorder;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AuthServiceLoginLockoutTest {

    private static final String EMAIL = "user@example.com";

    private AuthenticationManager authenticationManager;
    private LoginAttemptService loginAttemptService;
    private LoginActivityRecorder loginActivityRecorder;
    private AuthServiceImpl authService;

    @BeforeEach
    void setUp() {
        authenticationManager = mock(AuthenticationManager.class);
        loginAttemptService = mock(LoginAttemptService.class);
        loginActivityRecorder = mock(LoginActivityRecorder.class);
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
                loginAttemptService,
                loginActivityRecorder
        );
    }

    @Test
    void temporaryLockRejectsEvenWhenTheSubmittedPasswordCouldBeCorrect() {
        when(loginAttemptService.remainingTemporaryLockMinutes(EMAIL)).thenReturn(12L);

        LockedException exception = assertThrows(
                LockedException.class,
                () -> authService.login(loginRequest("valid-password"))
        );

        assertTrue(exception.getMessage().contains("12 minute(s)"));
        verify(authenticationManager, never()).authenticate(any());
        verify(loginAttemptService, never()).recordFailedAttempt(EMAIL);
    }

    @Test
    void wrongPasswordReturnsGenericMessageAndCountsFailure() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("provider detail"));
        when(loginAttemptService.recordFailedAttempt(EMAIL)).thenReturn(0L);

        BadCredentialsException exception = assertThrows(
                BadCredentialsException.class,
                () -> authService.login(loginRequest())
        );

        assertEquals("Email hoặc mật khẩu không chính xác", exception.getMessage());
        verify(loginAttemptService).recordFailedAttempt(EMAIL);
        verify(loginActivityRecorder).recordFailure(EMAIL);
    }

    @Test
    void unknownEmailUsesSameGenericMessageWithoutCounting() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new UsernameNotFoundException("User not found"));
        when(loginAttemptService.recordFailedAttempt(EMAIL)).thenReturn(0L);

        BadCredentialsException exception = assertThrows(
                BadCredentialsException.class,
                () -> authService.login(loginRequest())
        );

        assertEquals("Email hoặc mật khẩu không chính xác", exception.getMessage());
        verify(loginAttemptService).recordFailedAttempt(EMAIL);
    }

    @Test
    void reachingThresholdReturnsTemporaryLockMessage() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("Bad credentials"));
        when(loginAttemptService.recordFailedAttempt(EMAIL)).thenReturn(15L);

        LockedException exception = assertThrows(
                LockedException.class,
                () -> authService.login(loginRequest())
        );

        assertTrue(exception.getMessage().contains("15 minute(s)"));
        assertTrue(exception.getMessage().contains("administrator"));
        verify(loginActivityRecorder).recordFailure(EMAIL);
    }

    @Test
    void fourthLockoutReturnsPermanentLockMessage() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new BadCredentialsException("Bad credentials"));
        when(loginAttemptService.recordFailedAttempt(EMAIL)).thenReturn(-1L);

        LockedException exception = assertThrows(
                LockedException.class,
                () -> authService.login(loginRequest())
        );

        assertTrue(exception.getMessage().contains("locked after repeated failed sign-in attempts"));
        assertTrue(exception.getMessage().contains("Contact an administrator"));
    }

    @Test
    void permanentAdminLockIsNotCountedAsBadPassword() {
        when(authenticationManager.authenticate(any()))
                .thenThrow(new LockedException("User account is locked"));

        assertThrows(LockedException.class, () -> authService.login(loginRequest()));

        verify(loginAttemptService, never()).recordFailedAttempt(EMAIL);
    }

    private LoginRequest loginRequest() {
        return loginRequest("wrong-password");
    }

    private LoginRequest loginRequest(String password) {
        return LoginRequest.builder()
                .email(EMAIL)
                .password(password)
                .build();
    }
}
