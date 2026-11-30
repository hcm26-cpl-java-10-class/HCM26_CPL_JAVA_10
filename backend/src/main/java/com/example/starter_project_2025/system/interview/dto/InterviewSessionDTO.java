package com.example.starter_project_2025.system.interview.dto;

import com.example.starter_project_2025.system.interview.domain.InterviewSessionStatus;

import java.time.Instant;
import java.time.LocalDateTime;

public record InterviewSessionDTO(
        Long id,
        Long version,
        Long interviewTypeId,
        String interviewTypeName,
        Long studentId,
        String studentName,
        Long interviewerId,
        String interviewerName,
        LocalDateTime startsAt,
        String timeZone,
        String meetingUrl,
        InterviewSessionStatus status,
        Instant scorecardSubmittedAt,
        Instant feedbackPublishedAt) {
}
