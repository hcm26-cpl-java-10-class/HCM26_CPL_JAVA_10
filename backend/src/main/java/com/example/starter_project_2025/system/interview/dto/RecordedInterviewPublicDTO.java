package com.example.starter_project_2025.system.interview.dto;

import java.util.List;
import java.math.BigDecimal;
import java.time.Instant;

public record RecordedInterviewPublicDTO(
        String recipientName,
        String interviewTypeName,
        List<String> questions,
        String status,
        boolean videoAvailable,
        boolean aiProcessingConsentGiven,
        Instant feedbackPublishedAt,
        String overallFeedback,
        String recommendation,
        List<PublishedScoreDTO> scores
) {
    public record PublishedScoreDTO(String competencyName, BigDecimal score, BigDecimal weight,
                                    Integer maxScore, String feedback) { }
}
