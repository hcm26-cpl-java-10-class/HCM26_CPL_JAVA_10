package com.example.starter_project_2025.system.auth.authentication;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.auth.authentication.dto.request.ForgotPasswordRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.LoginRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.RegisterRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.ResetPasswordRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.request.TokenRequest;
import com.example.starter_project_2025.system.auth.authentication.dto.response.AuthenticationResponse;
import com.example.starter_project_2025.system.auth.authentication.dto.response.UserSessionDTO;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.auth.util.CookieUtil;
import com.example.starter_project_2025.system.auth.verify.VerificationService;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/auth")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Tag(name = "Authentication", description = "APIs for user authentication and registration")
public class AuthController {

    AuthService authService;
    RefreshTokenService refreshTokenService;
    CookieUtil cookieUtil;
    VerificationService verificationService;

    @PostMapping("/login")
    public ResponseEntity<AuthenticationResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest servletRequest,
            HttpServletResponse response
    ) {
        String deviceId = cookieUtil.getOrCreateDeviceId(servletRequest);
        AuthenticationResponse authenticationResponse = authService.login(
                request,
                servletRequest.getRemoteAddr(),
                servletRequest.getHeader("User-Agent"),
                deviceId
        );

        if (Boolean.TRUE.equals(authenticationResponse.getTwoFactorRequired())) {
            cookieUtil.setPreAuthTokenCookie(response, authenticationResponse.getPreAuthToken());
            cookieUtil.clearRefreshTokenCookie(response);
            authenticationResponse.setPreAuthToken(null);
        } else {
            cookieUtil.setRefreshTokenCookie(response, authenticationResponse.getRefreshToken());
            authenticationResponse.setRefreshToken(null);
        }
        cookieUtil.setDeviceIdCookie(response, deviceId);

        return ResponseEntity.ok(authenticationResponse);
    }

    @PostMapping("/register")
    public ResponseEntity<Void> registerUser(
            @Valid @RequestBody RegisterRequest request
    ) {
        authService.register(request);

        return ResponseEntity.noContent().build();
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthenticationResponse> refreshToken(
            @CookieValue(value = "refreshToken", required = false) String refreshToken,
            HttpServletResponse response
    ) {
        if (refreshToken == null || refreshToken.isBlank()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }

        AuthenticationResponse authenticationResponse = authService.refresh(new TokenRequest(refreshToken));

        cookieUtil.setRefreshTokenCookie(response, authenticationResponse.getRefreshToken());
        authenticationResponse.setRefreshToken(null);

        return ResponseEntity.ok(authenticationResponse);
    }

    @GetMapping("/sessions")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<UserSessionDTO>> activeSessions(
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest request
    ) {
        Long userId = principal.getUser().getId();
        String currentSessionId = cookieUtil.getRefreshTokenFromCookie(request)
                .map(token -> refreshTokenService.getSessionIdForUser(token, userId))
                .orElse(null);
        return ResponseEntity.ok(refreshTokenService.getActiveSessions(userId, currentSessionId));
    }

    @DeleteMapping("/sessions/{sessionId}")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> revokeSession(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String sessionId
    ) {
        refreshTokenService.revokeSession(principal.getUser().getId(), sessionId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/sessions/revoke-others")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Integer>> revokeOtherSessions(
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest request
    ) {
        Long userId = principal.getUser().getId();
        String currentSessionId = cookieUtil.getRefreshTokenFromCookie(request)
                .map(token -> refreshTokenService.getSessionIdForUser(token, userId))
                .orElseThrow(() -> new BadRequestException(
                        "The current authenticated session could not be identified"));
        int revokedCount = refreshTokenService.revokeOtherSessions(
                userId, currentSessionId, "USER_REVOKED_OTHER_SESSIONS");
        return ResponseEntity.ok(Map.of("revokedCount", revokedCount));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        String refreshToken = cookieUtil.getRefreshTokenFromCookie(request)
                .orElse(null);

        if (refreshToken != null) {
            authService.logout(new TokenRequest(refreshToken));
            cookieUtil.clearRefreshTokenCookie(response);
        }

        return ResponseEntity.noContent().build();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Void> forgotPassword(
            @Valid @RequestBody ForgotPasswordRequest request
    ) {
        verificationService.sendForgotPassword(request.email());

        return ResponseEntity.noContent().build();
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<Void> resendVerification(
            @RequestParam("email") String email
    ) {
        verificationService.resendVerification(email);

        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(
            @RequestBody ResetPasswordRequest request
    ) {
        authService.resetPassword(request);
        return ResponseEntity.noContent().build();
    }

}
