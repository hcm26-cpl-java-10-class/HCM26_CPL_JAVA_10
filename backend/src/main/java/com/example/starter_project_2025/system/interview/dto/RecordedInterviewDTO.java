package com.example.starter_project_2025.system.interview.dto;

import com.example.starter_project_2025.system.interview.domain.RecordedInterviewStatus;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewAnalysisStatus;

import java.time.Instant;
import java.time.LocalDateTime;

public record RecordedInterviewDTO(
        Long id,
        String recipientName,
        String recipientEmail,
        String interviewTypeName,
        java.util.List<String> questions,
        RecordedInterviewStatus status,
        LocalDateTime createdAt,
        Instant startsAt,
        Instant invitationExpiresAt,
        Integer durationMinutes,
        Integer violationLimit,
        boolean questionScoringEnabled,
        Instant interviewStartedAt,
        Instant submittedAt,
        Instant scorecardSubmittedAt,
        Instant videoExpiresAt,
        boolean videoAvailable,
        boolean transcriptAvailable,
        int focusViolationCount,
        String failureReason,
        java.util.List<RecordedInterviewViolationDTO> violationEvents,
        java.util.List<RecordedInterviewPublicDTO.AnswerDTO> answers,
        boolean scorecardSubmitted,
        boolean feedbackPublished,
        boolean archived,
        String emailStatus,
        boolean reviewAllowed,
        String assignedReviewerName,
        RecordedInterviewAnalysisStatus aiAnalysisStatus,
        int aiAnalysisAttempts,
        String aiAnalysisError
) { }
