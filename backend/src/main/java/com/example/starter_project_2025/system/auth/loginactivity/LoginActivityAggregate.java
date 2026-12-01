package com.example.starter_project_2025.system.auth.loginactivity;

import java.time.Instant;

public record LoginActivityAggregate(
        Long userId,
        Long failuresLast15Minutes,
        Long failuresLast24Hours,
        Long failuresLast7Days,
        Long successesLast24Hours,
        Long eventsLast30Days,
        Instant lastActivityAt
) {
}
