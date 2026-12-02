package com.example.starter_project_2025.system.interview.dto;

import com.example.starter_project_2025.system.interview.domain.InterviewBookingStatus;

import java.time.LocalDateTime;

public record InterviewBookingRequestDTO(
        Long id,
        Long availabilitySlotId,
        Long interviewId,
        String studentName,
        String interviewerName,
        Long interviewTypeId,
        String interviewTypeName,
        LocalDateTime startsAt,
        String timeZone,
        String meetingUrl,
        InterviewBookingStatus status) {
}
