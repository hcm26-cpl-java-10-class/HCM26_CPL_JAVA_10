package com.example.starter_project_2025.system.exam.interview.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * Input item for adding a Question Bank snapshot or a custom question to an interview session.
 */
public record InterviewSessionQuestionInput(
        Long sourceQuestionId,
        @Size(max = 2000) String questionText,
        @Size(max = 40) String questionType,
        @Size(max = 255) String topic,
        @Size(max = 1000) String evaluationCriteria,
        @Min(10) Integer timeLimitSeconds,
        @DecimalMin("0.01") BigDecimal maxScore
) {
}
