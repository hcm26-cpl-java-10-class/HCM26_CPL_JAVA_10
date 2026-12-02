package com.example.starter_project_2025.system.rbac.useranomaly;

import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityOutcome;

import java.time.Instant;
import java.util.List;

public record LoginActivityTimelineDTO(
        List<Event> events,
        int page,
        int size,
        long totalEvents,
        int totalPages
) {
    public record Event(Long id, Instant occurredAt, LoginActivityOutcome outcome) {
    }
}
