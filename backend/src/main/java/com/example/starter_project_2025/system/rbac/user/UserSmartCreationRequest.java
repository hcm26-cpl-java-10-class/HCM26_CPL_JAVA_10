package com.example.starter_project_2025.system.rbac.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UserSmartCreationRequest(
        @NotBlank(message = "Profile text is required")
        @Size(max = 12000, message = "Profile text must not exceed 12000 characters")
        String profile
) {
}
