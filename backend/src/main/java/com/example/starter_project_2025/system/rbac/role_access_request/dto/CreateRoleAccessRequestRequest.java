package com.example.starter_project_2025.system.rbac.role_access_request.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateRoleAccessRequestRequest(
        @NotNull Long roleId,
        @NotBlank @Size(max = 1000) String reason
) {
}
