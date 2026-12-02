package com.example.starter_project_2025.system.interview.dto;

import java.time.Instant;
import java.util.List;

public record RecordedInterviewTranscriptPreviewDTO(
        List<Transcript> transcripts,
        String model,
        Instant generatedAt
) {
    public record Transcript(
            int questionNumber,
            String question,
            String answer,
            boolean speechDetected,
            String reviewNote
    ) { }
}
