package com.example.starter_project_2025.system.exam.interview.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Request body for joining a live interview session using a room code.
 */
public record JoinInterviewByCodeRequest(
        @NotBlank(message = "Room code is required")
        @Size(max = 32)
        String roomCode
) {
}
