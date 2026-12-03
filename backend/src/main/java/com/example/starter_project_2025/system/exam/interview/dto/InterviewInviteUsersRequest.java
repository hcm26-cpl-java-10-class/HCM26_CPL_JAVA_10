package com.example.starter_project_2025.system.exam.interview.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Request to invite multiple selected active student user IDs.
 */
public record InterviewInviteUsersRequest(
        @NotEmpty(message = "At least one user must be selected")
        List<Long> userIds,

        @Size(max = 500)
        String note,

        LocalDateTime expiresAt
) {
}
