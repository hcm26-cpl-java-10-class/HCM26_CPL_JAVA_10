package com.example.starter_project_2025.system.rbac.useranomaly;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SessionSecurityReviewRequest(
        @NotNull UserAnomalyReviewOutcome outcome,
        @Size(max = 1000) String note
) {
}
