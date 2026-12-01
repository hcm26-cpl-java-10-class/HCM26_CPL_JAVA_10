package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewInvitationStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewParticipantStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;

import java.time.LocalDateTime;

/**
 * Validation result returned before a user enters an interview room by code or link.
 */
public record InterviewJoinResolveDTO(
        Long sessionId,
        String title,
        String description,
        String ownerName,
        String roomCode,
        LocalDateTime scheduledStart,
        LocalDateTime scheduledEnd,
        InterviewSessionStatus sessionStatus,
        boolean isOwner,
        boolean canJoin,
        String denyReason,
        String denyMessage,
        InterviewInvitationStatus myInvitationStatus,
        InterviewParticipantStatus myParticipantStatus,
        Long participantId
) {
}
