package com.example.starter_project_2025.system.exam.interview.domain;

/**
 * Invitation status specific to live interview sessions (isolated from Assessment invitations).
 */
public enum InterviewInvitationStatus {
    PENDING,
    ACCEPTED,
    REJECTED,
    REVOKED,
    EXPIRED,
    COMPLETED
}
