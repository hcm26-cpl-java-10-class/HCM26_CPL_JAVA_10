package com.example.starter_project_2025.system.rbac.role_delegation.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public record CreateRoleDelegationRequest(
        @NotNull Long delegateeId,
        @NotNull Long roleId,
        @NotNull LocalDateTime startAt,
        @NotNull LocalDateTime endAt,
        @NotBlank @Size(max = 1000) String reason
) {
}
