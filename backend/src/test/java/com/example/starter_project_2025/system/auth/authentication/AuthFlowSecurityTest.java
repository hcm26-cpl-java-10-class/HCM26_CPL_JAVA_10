package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.audit.AuditLogService;
import com.example.starter_project_2025.system.audit.guard.SecurityAlertService;
import com.example.starter_project_2025.system.auth.audit.AuthAuditAction;
import com.example.starter_project_2025.system.auth.audit.AuthAuditService;
import com.example.starter_project_2025.system.auth.authentication.dto.request.ChangePasswordRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.LoginRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.TokenRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.response.AuthenticationResponse;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityRecorder;
import com.example.starter_project_2025.system.auth.token.onetime.OneTimeTokenService;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshToken;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenRepository;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenServiceImpl;
import com.example.starter_project_2025.system.auth.twofactor.TwoFactorService;
import com.example.starter_project_2025.system.auth.verify.VerificationService;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.rbac.useranomaly.SessionAnomalyService;
import com.example.starter_project_2025.system.rbac.useranomaly.UserAnomalyDetectionService;
import com.example.starter_project_2025.security.UserDetailsServiceImpl;
import com.example.starter_project_2025.security.UserPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.core.Authentication;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verifyNoInteractions;
import java.util.Optional;

@ExtendWith(MockitoExtension.class)
class AuthFlowSecurityTest {

    @Mock AuthenticationManager authenticationManager;
    @Mock UserDetailsServiceImpl userDetailsService;
    @Mock VerificationService verificationService;
    @Mock RefreshTokenService refreshTokenService;
    @Mock OneTimeTokenService oneTimeTokenService;
    @Mock AuthMapper authMapper;
    @Mock UserRepository userRepository;
    @Mock RoleRepository roleRepository;
    @Mock TenantRepository tenantRepository;
    @Mock PasswordEncoder passwordEncoder;
    @Mock LoginActivityRecorder loginActivityRecorder;
    @Mock UserAnomalyDetectionService userAnomalyDetectionService;
    @Mock SessionAnomalyService sessionAnomalyService;
    @Mock TwoFactorService twoFactorService;
    @Mock AuthAuditService authAuditService;
    @Mock AuditLogService auditLogService;
    @Mock SecurityAlertService securityAlertService;
    @Mock JwtEncoder jwtEncoder;
    @Mock JwtDecoder jwtDecoder;
    @Mock RefreshTokenRepository refreshTokenRepository;

    private AuthServiceImpl authService;

    @BeforeEach
    void setUp() {
        authService = new AuthServiceImpl(
                authenticationManager,
                userDetailsService,
                verificationService,
                refreshTokenService,
                oneTimeTokenService,
                authMapper,
                userRepository,
                roleRepository,
                tenantRepository,
                passwordEncoder,
                loginActivityRecorder,
                userAnomalyDetectionService,
                sessionAnomalyService,
                twoFactorService,
                authAuditService,
                auditLogService,
                securityAlertService
        );
    }

    @Test
    void adminSessionRevocationRevokesTokensAndRecordsAudit() {
        User target = User.builder().email("target@example.com").build();
        target.setId(42L);
        target.setTenantId(7L);
        when(userRepository.findById(42L)).thenReturn(Optional.of(target));

        authService.adminRevokeUserSessions(1L, "admin@example.com", 42L, "127.0.0.1", "test-agent");

        verify(refreshTokenService).revokeAllRefreshTokens(42L, "ADMIN_REVOKED");
        verify(authAuditService).record(
                7L,
                1L,
                "admin@example.com",
                42L,
                AuthAuditAction.ADMIN_SESSIONS_REVOKED,
                "127.0.0.1",
                "test-agent",
                "targetEmail=target@example.com"
        );
    }

    @Test
    void refreshRejectsLockedUserAndRevokesTheirTokens() {
        User locked = User.builder().email("locked@example.com").locked(true).build();
        locked.setId(22L);
        RefreshToken token = RefreshToken.builder()
                .user(locked)
                .expiryDate(Instant.now().plusSeconds(3600))
                .revoked(false)
                .build();
        when(refreshTokenService.verifyRefreshToken("raw-token")).thenReturn(token);

        assertThrows(org.springframework.security.authentication.LockedException.class,
                () -> authService.refresh(new TokenRequest("raw-token")));

        verify(refreshTokenService).revokeAllRefreshTokens(22L);
        verifyNoInteractions(userDetailsService);
    }

    @Test
    void changePasswordSavesNewHash() {
        User user = User.builder()
                .email("user@example.com")
                .passwordHash("encoded-old")
                .isActive(true)
                .locked(false)
                .build();
        user.setId(5L);

        when(userRepository.findById(5L)).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("OldPass@123", "encoded-old")).thenReturn(true);
        when(passwordEncoder.encode("NewPass@456")).thenReturn("encoded-new");

        authService.changePassword(5L, new ChangePasswordRequest("OldPass@123", "NewPass@456"));

        verify(userRepository).save(user);
        org.junit.jupiter.api.Assertions.assertEquals("encoded-new", user.getPasswordHash());
    }

    @Test
    void logoutRevokesSubmittedRefreshToken() {
        authService.logout(new TokenRequest("cookie-raw"));

        verify(refreshTokenService).revokeRefreshToken("cookie-raw");
    }

    @Test
    void enabledTwoFactorReturnsChallengeWithoutIssuingSessionTokens() {
        User user = User.builder().email("user@example.com").locked(false).build();
        user.setId(42L);
        UserPrincipal principal = org.mockito.Mockito.mock(UserPrincipal.class);
        when(principal.getUser()).thenReturn(user);
        Authentication authentication = new UsernamePasswordAuthenticationToken(
                principal, null, List.of());
        when(authenticationManager.authenticate(any())).thenReturn(authentication);
        when(twoFactorService.isEnabled(42L)).thenReturn(true);
        when(twoFactorService.createPreAuthToken(user, false, false)).thenReturn("short-lived-pre-auth");

        AuthenticationResponse response = authService.login(
                LoginRequest.builder().email(user.getEmail()).password("password123").build());

        org.junit.jupiter.api.Assertions.assertTrue(response.getTwoFactorRequired());
        org.junit.jupiter.api.Assertions.assertNull(response.getAccessToken());
        org.junit.jupiter.api.Assertions.assertEquals("short-lived-pre-auth", response.getPreAuthToken());
        verifyNoInteractions(refreshTokenService);
    }

    @Test
    void verifyRefreshTokenRejectsRevokedToken() {
        RefreshTokenServiceImpl realRefresh = new RefreshTokenServiceImpl(
                jwtEncoder, jwtDecoder, refreshTokenRepository, roleRepository
        );
        RefreshToken revoked = RefreshToken.builder()
                .revoked(true)
                .expiryDate(Instant.now().plusSeconds(3600))
                .build();
        when(refreshTokenRepository.findByTokenHash(anyString())).thenReturn(Optional.of(revoked));

        assertThrows(BadRequestException.class, () -> realRefresh.verifyRefreshToken("some-token"));
        verify(refreshTokenRepository, never()).save(any(RefreshToken.class));
    }
}
