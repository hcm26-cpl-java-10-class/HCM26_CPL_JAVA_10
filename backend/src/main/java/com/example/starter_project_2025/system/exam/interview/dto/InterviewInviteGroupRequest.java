package com.example.starter_project_2025.system.exam.interview.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Request to invite students from a Course or Department (optionally filtered by selected userIds).
 */
public record InterviewInviteGroupRequest(
        @NotNull(message = "Target Course or Department ID is required")
        Long targetId,

        List<Long> userIds,

        @Size(max = 500)
        String note,

        LocalDateTime expiresAt
) {
}
