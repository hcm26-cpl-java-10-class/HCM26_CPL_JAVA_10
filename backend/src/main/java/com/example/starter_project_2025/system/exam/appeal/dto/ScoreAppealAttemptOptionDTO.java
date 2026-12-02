package com.example.starter_project_2025.system.exam.appeal.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record ScoreAppealAttemptOptionDTO(
        Long attemptId,
        Long examId,
        String examTitle,
        int attemptNumber,
        BigDecimal score,
        BigDecimal maxScore,
        Instant submittedAt
) {
}
