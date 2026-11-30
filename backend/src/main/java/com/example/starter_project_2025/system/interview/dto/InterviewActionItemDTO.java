package com.example.starter_project_2025.system.interview.dto;

import java.time.Instant;
import java.time.LocalDate;

public record InterviewActionItemDTO(
        Long id,
        String title,
        String description,
        LocalDate dueDate,
        Instant completedAt,
        Long version) {
}
