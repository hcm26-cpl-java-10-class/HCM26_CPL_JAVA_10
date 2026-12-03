package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewAnswerStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewEvaluationStatus;

import java.math.BigDecimal;
import java.time.Instant;

public record InterviewQuestionEvaluationItemDTO(
        Long questionId,
        Long sourceQuestionId,
        String questionText,
        String questionType,
        String topic,
        String evaluationCriteria,
        Integer timeLimitSeconds,
        BigDecimal maxScore,
        int displayOrder,
        Long evaluationId,
        String answerText,
        InterviewAnswerStatus answerStatus,
        Instant answeredAt,
        BigDecimal score,
        String feedback,
        InterviewEvaluationStatus evaluationStatus,
        Instant gradedAt
) {
}
