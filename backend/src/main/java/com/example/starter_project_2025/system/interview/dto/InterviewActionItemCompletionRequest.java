package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.constraints.NotNull;

public record InterviewActionItemCompletionRequest(
        @NotNull Long version,
        @NotNull Boolean completed) {
}
