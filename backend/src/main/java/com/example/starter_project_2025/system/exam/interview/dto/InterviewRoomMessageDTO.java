package com.example.starter_project_2025.system.exam.interview.dto;

import java.time.Instant;

/**
 * In-room comment / chat message shared between teacher/host and participants.
 */
public record InterviewRoomMessageDTO(
        Long id,
        Long sessionId,
        Long senderId,
        String senderName,
        String senderRole,
        boolean fromMe,
        String messageText,
        Instant sentAt
) {
}
