package com.example.starter_project_2025.system.exam.interview.dto;

import jakarta.validation.constraints.Size;

public record SaveOverallEvaluationRequest(
        @Size(max = 2000)
        String overallFeedback
) {
}
