package com.example.starter_project_2025.system.rbac.useranomaly;

import java.time.Instant;

public record SessionSecurityEventDTO(
        Long id,
        Long userId,
        String email,
        String fullName,
        String sessionId,
        SessionSecurityEventType type,
        SessionSecuritySeverity severity,
        String ipAddress,
        String userAgent,
        String deviceId,
        String detail,
        Instant createdAt,
        boolean reviewed,
        UserAnomalyReviewOutcome reviewOutcome,
        String reviewNote,
        Instant reviewedAt,
        String reviewedBy
) {
}
