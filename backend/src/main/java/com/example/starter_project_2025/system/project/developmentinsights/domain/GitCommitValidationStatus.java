package com.example.starter_project_2025.system.project.developmentinsights.domain;

public enum GitCommitValidationStatus {
    PASSED,
    FAILED,
    MISSING,
    INVALID,
    OUTSIDE_PROJECT,
    NOT_EVALUATED;

    public boolean isViolation() {
        return this == FAILED || this == MISSING || this == INVALID || this == OUTSIDE_PROJECT;
    }
}
