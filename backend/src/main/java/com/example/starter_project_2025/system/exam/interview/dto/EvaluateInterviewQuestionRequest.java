package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewEvaluationStatus;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record EvaluateInterviewQuestionRequest(
        BigDecimal score,
        @Size(max = 2000)
        String feedback,
        InterviewEvaluationStatus evaluationStatus
) {
}
