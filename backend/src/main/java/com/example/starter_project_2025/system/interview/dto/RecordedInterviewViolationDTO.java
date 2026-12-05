package com.example.starter_project_2025.system.interview.dto;

import java.time.Instant;

public record RecordedInterviewViolationDTO(
        String type,
        Instant occurredAt,
        String description
) { }
