package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

public record RecordedInterviewScorecardRequest(
        @NotNull Long version,
        @Size(max = 10000) String privateNotes,
        @Size(max = 5000) String overallFeedback,
        @Size(max = 40) String recommendation,
        @NotNull Boolean submit,
        @Valid List<CriterionScoreRequest> scores,
        @Valid List<QuestionScoreRequest> questionScores) {

    public record CriterionScoreRequest(
            @NotNull String competencyName,
            @DecimalMin("0.00") BigDecimal score,
            @Size(max = 2000) String feedback) {
    }

    public record QuestionScoreRequest(
            @NotNull Integer questionNumber,
            @DecimalMin("0.00") BigDecimal score,
            @Size(max = 2000) String feedback) {
    }
}
