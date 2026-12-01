package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewRoomMode;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

/**
 * Request payload to update basic settings or status of an existing interview session.
 */
public record UpdateInterviewSessionRequest(
        @Size(max = 200)
        String title,

        @Size(max = 2000)
        String description,

        LocalDateTime scheduledStart,

        LocalDateTime scheduledEnd,

        @Min(1)
        Integer durationMinutes,

        Boolean allowQuestionNavigation,

        InterviewSessionStatus status,

        InterviewRoomMode roomMode
) {
    public UpdateInterviewSessionRequest(
            String title,
            String description,
            LocalDateTime scheduledStart,
            LocalDateTime scheduledEnd,
            Integer durationMinutes,
            Boolean allowQuestionNavigation,
            InterviewSessionStatus status
    ) {
        this(title, description, scheduledStart, scheduledEnd, durationMinutes,
                allowQuestionNavigation, status, null);
    }
}
