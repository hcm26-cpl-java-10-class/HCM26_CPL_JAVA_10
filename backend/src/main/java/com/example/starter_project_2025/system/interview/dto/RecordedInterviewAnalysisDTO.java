package com.example.starter_project_2025.system.interview.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record RecordedInterviewAnalysisDTO(
        List<AnswerTranscript> transcripts,
        List<ScoreProposal> proposals,
        String overallFeedbackSuggestion,
        String recommendationSuggestion,
        String model,
        Instant analyzedAt,
        int focusViolationCount
) {
    public record AnswerTranscript(
            int questionNumber,
            String question,
            String answer,
            boolean speechDetected,
            String reviewNote
    ) { }

    public record ScoreProposal(
            int questionNumber,
            String competencyName,
            BigDecimal score,
            int maxScore,
            String feedback,
            String confidence
    ) { }
}
