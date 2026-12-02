package com.example.starter_project_2025.system.auth.authentication.dto.request;

public record ChangePasswordRequest(
        String currentPassword,
        String newPassword
) {
}
