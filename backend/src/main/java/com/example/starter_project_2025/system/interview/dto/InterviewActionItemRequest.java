package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record InterviewActionItemRequest(
        @NotBlank @Size(max = 120) String title,
        @Size(max = 1000) String description,
        LocalDate dueDate) {
}
