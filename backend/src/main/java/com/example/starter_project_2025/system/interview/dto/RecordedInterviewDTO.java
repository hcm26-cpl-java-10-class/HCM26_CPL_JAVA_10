package com.example.starter_project_2025.system.interview.dto;

import com.example.starter_project_2025.system.interview.domain.RecordedInterviewStatus;

import java.time.Instant;
import java.time.LocalDateTime;

public record RecordedInterviewDTO(
        Long id,
        String recipientName,
        String recipientEmail,
        String interviewTypeName,
        RecordedInterviewStatus status,
        LocalDateTime createdAt,
        Instant submittedAt,
        Instant videoExpiresAt,
        boolean videoAvailable,
        boolean scorecardSubmitted,
        boolean feedbackPublished,
        String emailStatus
) { }
