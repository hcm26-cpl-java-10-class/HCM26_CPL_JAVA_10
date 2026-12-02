package com.example.starter_project_2025.system.rbac.useranomaly;

import java.time.Instant;

public record UserAnomalyReviewDTO(
        Long userId,
        Instant reviewedAt,
        Instant reviewedThrough,
        String reviewedBy,
        UserAnomalyReviewOutcome outcome,
        String note
) {
}
