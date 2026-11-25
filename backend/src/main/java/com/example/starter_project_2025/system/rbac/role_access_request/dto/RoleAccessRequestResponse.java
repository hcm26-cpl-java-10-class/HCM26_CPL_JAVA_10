package com.example.starter_project_2025.system.rbac.role_access_request.dto;

import com.example.starter_project_2025.system.rbac.role_access_request.RoleAccessRequestStatus;

import java.time.LocalDateTime;

public record RoleAccessRequestResponse(
        Long id,
        Long requesterId,
        String requesterName,
        String requesterEmail,
        Long roleId,
        String roleName,
        String reason,
        RoleAccessRequestStatus status,
        Long reviewerId,
        String reviewerName,
        String reviewerEmail,
        String reviewNote,
        LocalDateTime reviewedAt,
        Long revokedById,
        String revokedByName,
        String revokedByEmail,
        LocalDateTime revokedAt,
        String revokeReason,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {
}
