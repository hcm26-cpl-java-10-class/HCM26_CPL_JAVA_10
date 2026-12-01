package com.example.starter_project_2025.system.auth.twofactor;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class TwoFactorDtos {

    private TwoFactorDtos() {
    }

    public record StatusResponse(boolean enabled) {
    }

    public record SetupResponse(String otpAuthUri, String qrCodeDataUri, String manualEntryKey) {
    }

    public record EnableRequest(
            @NotBlank @Pattern(regexp = "[0-9]{6}", message = "Code must contain six digits") String code
    ) {
    }

    public record CodeRequest(
            @NotBlank @Size(max = 64) String code
    ) {
    }

    public record PasswordCodeRequest(
            @NotBlank String password,
            @NotBlank @Size(max = 64) String code
    ) {
    }

    public record VerifyRequest(
            String preAuthToken,
            @NotBlank @Size(max = 64) String code
    ) {
    }

    public record AdminResetRequest(
            @NotBlank @Size(max = 500) String reason
    ) {
    }

    public record RecoveryCodesResponse(List<String> recoveryCodes) {
    }

    public record EnableResponse(List<String> recoveryCodes, boolean notificationSent) {
    }

    public record VerificationErrorResponse(
            int status,
            String code,
            String message,
            Integer attemptsRemaining
    ) {
    }
}
