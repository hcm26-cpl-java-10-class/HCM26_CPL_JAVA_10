package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewParticipantStatus;

import java.time.Instant;

public record InterviewParticipantDTO(
        Long id,
        Long sessionId,
        Long studentId,
        String studentName,
        String studentEmail,
        InterviewParticipantStatus status,
        int queueOrder,
        Instant joinedAt,
        Instant calledAt,
        Instant startedAt,
        Instant completedAt
) {
}
