package com.example.starter_project_2025.system.exam.interview.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request body for posting an in-room message or comment during a live interview.
 */
public record SendInterviewRoomMessageRequest(
        @NotBlank(message = "Message cannot be empty")
        @Size(max = 2000, message = "Message must be 2000 characters or fewer")
        String messageText
) {
}
