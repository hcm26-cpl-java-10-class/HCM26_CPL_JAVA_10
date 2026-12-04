package com.example.starter_project_2025.system.exam.interview.dto;

/**
 * Per-recipient outcome for batch interview invitations.
 */
public record InterviewBatchInviteItemDTO(
        String email,
        Long userId,
        String fullName,
        Long invitationId,
        Outcome status,
        String reason
) {
    public enum Outcome {
        INVITED,
        SKIPPED,
        EMAIL_NOT_REGISTERED,
        FAILED
    }
}
