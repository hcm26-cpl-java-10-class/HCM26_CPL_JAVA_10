package com.example.starter_project_2025.system.exam.interview.dto;

import java.math.BigDecimal;

/**
 * Read-only snapshot representation of an interview session question.
 */
public record InterviewSessionQuestionDTO(
        Long id,
        Long sessionId,
        Long sourceQuestionId,
        String questionText,
        String questionType,
        String topic,
        String evaluationCriteria,
        Integer timeLimitSeconds,
        BigDecimal maxScore,
        int displayOrder
) {
}
