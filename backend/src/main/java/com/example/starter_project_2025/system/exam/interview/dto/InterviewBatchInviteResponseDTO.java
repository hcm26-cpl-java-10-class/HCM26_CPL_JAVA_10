package com.example.starter_project_2025.system.exam.interview.dto;

import java.util.List;

/**
 * Summary response for multi-recipient interview invitation requests.
 */
public record InterviewBatchInviteResponseDTO(
        int totalRequested,
        int invitedCount,
        int skippedCount,
        int notRegisteredCount,
        int failedCount,
        List<InterviewBatchInviteItemDTO> items
) {
}
