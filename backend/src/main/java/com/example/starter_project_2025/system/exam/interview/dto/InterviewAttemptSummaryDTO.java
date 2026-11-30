package com.example.starter_project_2025.system.exam.interview.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record InterviewAttemptSummaryDTO(
        Long attemptId,
        Long examId,
        Long studentId,
        String studentName,
        String studentEmail,
        String status,
        Instant startedAt,
        BigDecimal finalScore,
        long interviewQuestionCount
) {
}
