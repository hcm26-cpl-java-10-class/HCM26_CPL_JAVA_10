package com.example.starter_project_2025.system.exam.interview.domain;

/**
 * Waiting queue and live interview status for an interview participant.
 */
public enum InterviewParticipantStatus {
    WAITING,
    CALLED,
    IN_INTERVIEW,
    COMPLETED,
    SKIPPED,
    CANCELLED
}
