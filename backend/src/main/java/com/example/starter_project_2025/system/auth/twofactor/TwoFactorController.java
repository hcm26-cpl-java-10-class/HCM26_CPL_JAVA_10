package com.example.starter_project_2025.system.auth.twofactor;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.auth.authentication.AuthService;
import com.example.starter_project_2025.system.auth.authentication.dto.response.AuthenticationResponse;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.auth.util.CookieUtil;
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
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/2fa")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class TwoFactorController {

    TwoFactorService twoFactorService;
    AuthService authService;
    RefreshTokenService refreshTokenService;
    CookieUtil cookieUtil;

    @GetMapping("/status")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<TwoFactorDtos.StatusResponse> status(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(new TwoFactorDtos.StatusResponse(
                twoFactorService.isEnabled(principal.getUser().getId())));
    }

    @PostMapping("/setup")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<TwoFactorDtos.SetupResponse> setup(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        TwoFactorService.TwoFactorSetup setup = twoFactorService.setup(principal.getUser().getId());
        return ResponseEntity.ok(new TwoFactorDtos.SetupResponse(
                setup.otpAuthUri(), setup.qrCodeDataUri(), setup.manualEntryKey()));
    }

    @PostMapping("/enable")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<TwoFactorDtos.EnableResponse> enable(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody TwoFactorDtos.EnableRequest body,
            HttpServletRequest request
    ) {
        TwoFactorService.EnableResult result = twoFactorService.enable(
                principal.getUser().getId(),
                body.code(),
                resolveClientIp(request),
                extractSessionId(request, principal.getUser().getId())
        );
        return ResponseEntity.ok(new TwoFactorDtos.EnableResponse(
                result.recoveryCodes(), result.notificationSent().get()));
    }

    @PostMapping("/disable")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Void> disable(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody TwoFactorDtos.PasswordCodeRequest body,
            HttpServletRequest request
    ) {
        twoFactorService.disable(
                principal.getUser().getId(),
                body.password(),
                body.code(),
                resolveClientIp(request),
                extractSessionId(request, principal.getUser().getId())
        );
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/recovery-codes/regenerate")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<TwoFactorDtos.RecoveryCodesResponse> regenerateRecoveryCodes(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody TwoFactorDtos.PasswordCodeRequest body,
            HttpServletRequest request
    ) {
        List<String> recoveryCodes = twoFactorService.regenerateRecoveryCodes(
                principal.getUser().getId(),
                body.password(),
                body.code(),
                resolveClientIp(request),
                extractSessionId(request, principal.getUser().getId())
        );
        return ResponseEntity.ok(new TwoFactorDtos.RecoveryCodesResponse(recoveryCodes));
    }

    @PostMapping("/verify")
    public ResponseEntity<AuthenticationResponse> verify(
            @Valid @RequestBody TwoFactorDtos.VerifyRequest body,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        String preAuthToken = StringUtils.hasText(body.preAuthToken())
                ? body.preAuthToken()
                : cookieUtil.getPreAuthTokenFromCookie(request).orElse(null);
        String deviceId = cookieUtil.getOrCreateDeviceId(request);
        AuthenticationResponse authenticationResponse = authService.verifyTwoFactorLogin(
                preAuthToken,
                body.code(),
                resolveClientIp(request),
                request.getHeader("User-Agent"),
                deviceId
        );

        cookieUtil.setRefreshTokenCookie(response, authenticationResponse.getRefreshToken());
        cookieUtil.setDeviceIdCookie(response, deviceId);
        cookieUtil.clearPreAuthTokenCookie(response);
        authenticationResponse.setRefreshToken(null);
        authenticationResponse.setTwoFactorRequired(null);
        return ResponseEntity.ok(authenticationResponse);
    }

    @PostMapping("/admin/users/{userId}/reset")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> adminReset(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long userId,
            @Valid @RequestBody TwoFactorDtos.AdminResetRequest body
    ) {
        twoFactorService.adminReset(principal.getUser().getId(), userId, body.reason());
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(TwoFactorVerificationException.class)
    public ResponseEntity<TwoFactorDtos.VerificationErrorResponse> handleVerificationFailure(
            TwoFactorVerificationException exception
    ) {
        Integer remaining = exception.getAttemptsRemaining() > 0
                ? exception.getAttemptsRemaining()
                : null;
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(
                new TwoFactorDtos.VerificationErrorResponse(
                        HttpStatus.UNAUTHORIZED.value(),
                        "TWO_FACTOR_INVALID",
                        exception.getMessage(),
                        remaining
                )
        );
    }

    @ExceptionHandler(TwoFactorRateLimiter.TwoFactorRateLimitedException.class)
    public ResponseEntity<TwoFactorDtos.VerificationErrorResponse> handleRateLimited() {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS).body(
                new TwoFactorDtos.VerificationErrorResponse(
                        HttpStatus.TOO_MANY_REQUESTS.value(),
                        "TWO_FACTOR_RATE_LIMITED",
                        "Too many invalid verification attempts. Please try again later.",
                        0
                )
        );
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (StringUtils.hasText(forwardedFor)) {
            return forwardedFor.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }

    private String extractSessionId(HttpServletRequest request, Long userId) {
        String refreshTokenValue = cookieUtil.getRefreshTokenFromCookie(request)
                .orElseThrow(() -> new BadRequestException(
                        "The current authenticated session could not be identified"));
        return refreshTokenService.getSessionIdForUser(refreshTokenValue, userId);
    }
}
