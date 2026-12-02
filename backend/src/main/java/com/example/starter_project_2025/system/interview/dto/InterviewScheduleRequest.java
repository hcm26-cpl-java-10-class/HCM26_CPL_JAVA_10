package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public record InterviewScheduleRequest(
        @NotNull Long interviewTypeId,
        @NotNull Long studentId,
        @NotNull Long interviewerId,
        Long version,
        @NotNull LocalDateTime startsAt,
        @NotBlank @Size(max = 64) String timeZone,
        @Size(max = 1000) String meetingUrl) {
}
