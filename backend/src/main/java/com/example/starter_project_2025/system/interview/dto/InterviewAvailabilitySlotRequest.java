package com.example.starter_project_2025.system.interview.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public record InterviewAvailabilitySlotRequest(
        Long interviewerId,
        @NotNull Long interviewTypeId,
        @NotNull LocalDateTime startsAt,
        @Size(max = 64) String timeZone,
        @Size(max = 1000) String meetingUrl) {
}
