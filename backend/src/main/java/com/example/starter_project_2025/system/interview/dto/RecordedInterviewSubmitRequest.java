package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record RecordedInterviewSubmitRequest(
        @Min(0) @Max(1000) int focusViolationCount,
        boolean terminatedForViolation
) { }
