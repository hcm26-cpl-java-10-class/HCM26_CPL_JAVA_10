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
        List<PublishedScoreDTO> scores,
        BigDecimal overallPercent,
        Instant startsAt,
        Instant invitationExpiresAt,
        Integer durationMinutes,
        Integer violationLimit,
        boolean questionScoringEnabled,
        Instant interviewStartedAt,
        Instant interviewDeadlineAt,
        int uploadedChunks,
        int focusViolationCount,
        List<RecordedInterviewViolationDTO> violationEvents,
        List<AnswerDTO> answers,
        List<PublishedQuestionScoreDTO> questionScores,
        String failureReason
) {
    public record PublishedScoreDTO(String competencyName, BigDecimal score, BigDecimal weight,
                                    Integer maxScore, String feedback) { }
    public record AnswerDTO(int questionNumber, String answer, boolean submitted, Instant updatedAt) { }
    public record PublishedQuestionScoreDTO(int questionNumber, BigDecimal score, String feedback) { }
}
