package com.example.starter_project_2025.system.exam.interview.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record CreateInterviewQuestionRequest(
        Long sourceQuestionId,
        @Size(max = 2000) String questionText,
        @Size(max = 40) String questionType,
        @Size(max = 255) String topic,
        @DecimalMin("0.0") BigDecimal maxScore
) {
}
