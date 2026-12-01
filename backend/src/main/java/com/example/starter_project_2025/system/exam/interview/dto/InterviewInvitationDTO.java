package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewInvitationSource;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewInvitationStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;

import java.time.LocalDateTime;

/**
 * Representation of a live interview invitation for both Teacher management and Student views.
 */
public record InterviewInvitationDTO(
        Long id,
        Long sessionId,
        String sessionTitle,
        String sessionDescription,
        String ownerName,
        InterviewSessionStatus sessionStatus,
        String roomCode,
        String joinPath,
        LocalDateTime scheduledStart,
        LocalDateTime scheduledEnd,
        Integer durationMinutes,
        Long studentId,
        String studentName,
        String studentEmail,
        InterviewInvitationStatus status,
        InterviewInvitationSource invitationSource,
        Long sourceCourseId,
        Long sourceDepartmentId,
        String note,
        LocalDateTime sentAt,
        LocalDateTime acceptedAt,
        LocalDateTime rejectedAt,
        LocalDateTime revokedAt,
        String revokedReason,
        LocalDateTime expiresAt,
        LocalDateTime createdAt
) {
}
