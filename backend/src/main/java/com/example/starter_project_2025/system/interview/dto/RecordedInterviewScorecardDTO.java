package com.example.starter_project_2025.system.interview.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record RecordedInterviewScorecardDTO(
        Long invitationId,
        Long version,
        String privateNotes,
        String overallFeedback,
        String recommendation,
        Instant submittedAt,
        Instant publishedAt,
        List<CriterionScoreDTO> scores) {

    public record CriterionScoreDTO(
            String competencyName,
            String competencyDescription,
            BigDecimal score,
            BigDecimal weight,
            Integer maxScore,
            String feedback) {
    }
}
