package com.example.starter_project_2025.system.rbac.role_delegation.dto;

import com.example.starter_project_2025.system.rbac.role_delegation.RoleDelegationStatus;

import java.time.LocalDateTime;

public record RoleDelegationResponse(
        Long id,
        Long delegatorId,
        String delegatorName,
        String delegatorEmail,
        Long delegateeId,
        String delegateeName,
        String delegateeEmail,
        Long roleId,
        String roleName,
        LocalDateTime startAt,
        LocalDateTime endAt,
        String reason,
        RoleDelegationStatus status,
        LocalDateTime revokedAt,
        String revokeReason,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
