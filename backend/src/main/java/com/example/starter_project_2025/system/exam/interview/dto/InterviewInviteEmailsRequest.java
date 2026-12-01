package com.example.starter_project_2025.system.exam.interview.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Request to invite multiple registered students by email address.
 */
public record InterviewInviteEmailsRequest(
        @NotEmpty(message = "At least one email address is required")
        List<String> emails,

        @Size(max = 500)
        String note,

        LocalDateTime expiresAt
) {
}
