package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewRoomMode;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Detailed view of a standalone interview session including its room code and configured questions.
 */
public record InterviewSessionDTO(
        Long id,
        String title,
        String description,
        Long ownerId,
        String ownerName,
        String ownerEmail,
        String roomCode,
        String joinPath,
        LocalDateTime scheduledStart,
        LocalDateTime scheduledEnd,
        Integer durationMinutes,
        InterviewSessionStatus status,
        InterviewRoomMode roomMode,
        boolean archived,
        boolean allowQuestionNavigation,
        long questionCount,
        long participantCount,
        long invitationCount,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        List<InterviewSessionQuestionDTO> questions
) {
}
