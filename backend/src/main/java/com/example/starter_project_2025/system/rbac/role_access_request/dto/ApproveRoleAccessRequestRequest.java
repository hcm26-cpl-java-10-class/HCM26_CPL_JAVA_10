package com.example.starter_project_2025.system.rbac.role_access_request.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ApproveRoleAccessRequestRequest(
        @NotNull @Min(1) @Max(365) Integer durationDays,
        @Size(max = 500) String reviewNote
) {
}
