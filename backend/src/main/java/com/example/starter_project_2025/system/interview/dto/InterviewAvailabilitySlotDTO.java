package com.example.starter_project_2025.system.interview.dto;

import com.example.starter_project_2025.system.interview.domain.InterviewAvailabilityStatus;

import java.time.LocalDateTime;

public record InterviewAvailabilitySlotDTO(
        Long id,
        Long interviewerId,
        String interviewerName,
        Long interviewTypeId,
        String interviewTypeName,
        LocalDateTime startsAt,
        String timeZone,
        Integer durationMinutes,
        String meetingUrl,
        InterviewAvailabilityStatus status) {
}
