package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

public record InterviewReminderPreferenceRequest(
        @NotNull @PositiveOrZero Integer reminderHours) {
}
