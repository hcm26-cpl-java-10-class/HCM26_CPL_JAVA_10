package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewInvitationStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewParticipantStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewRoomMode;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;

import java.time.LocalDateTime;

/**
 * Summary card DTO for teacher and student interview landing lists.
 */
public record InterviewSessionSummaryDTO(
        Long id,
        String title,
        String description,
        Long ownerId,
        String ownerName,
        String roomCode,
        String joinPath,
        LocalDateTime scheduledStart,
        LocalDateTime scheduledEnd,
        Integer durationMinutes,
        InterviewSessionStatus status,
        InterviewRoomMode roomMode,
        boolean archived,
        long questionCount,
        long participantCount,
        long invitationCount,
        InterviewInvitationStatus myInvitationStatus,
        InterviewParticipantStatus myParticipantStatus,
        LocalDateTime createdAt
) {
}
