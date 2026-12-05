package com.example.starter_project_2025.system.interview.dto;

public record RecordedInterviewViolationResultDTO(
        RecordedInterviewViolationDTO event,
        int violationCount,
        boolean shouldTerminate,
        String failureReason
) { }
