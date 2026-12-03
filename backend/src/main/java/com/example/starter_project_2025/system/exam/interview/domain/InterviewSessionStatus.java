package com.example.starter_project_2025.system.exam.interview.domain;

/**
 * Lifecycle status of a standalone live interview session.
 */
public enum InterviewSessionStatus {
    DRAFT,
    SCHEDULED,
    WAITING,
    IN_PROGRESS,
    COMPLETED,
    CANCELLED
}
