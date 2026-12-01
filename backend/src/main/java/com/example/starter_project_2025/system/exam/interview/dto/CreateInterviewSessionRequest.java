package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewRoomMode;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Request payload to create a standalone live interview session.
 */
public record CreateInterviewSessionRequest(
        @NotBlank(message = "Interview title is required")
        @Size(max = 200)
        String title,

        @Size(max = 2000)
        String description,

        LocalDateTime scheduledStart,

        LocalDateTime scheduledEnd,

        @Min(1)
        Integer durationMinutes,

        Boolean allowQuestionNavigation,

        InterviewSessionStatus initialStatus,

        @Valid
        List<InterviewSessionQuestionInput> initialQuestions,

        InterviewRoomMode roomMode
) {
    public CreateInterviewSessionRequest(
            String title,
            String description,
            LocalDateTime scheduledStart,
            LocalDateTime scheduledEnd,
            Integer durationMinutes,
            Boolean allowQuestionNavigation,
            InterviewSessionStatus initialStatus,
            List<InterviewSessionQuestionInput> initialQuestions
    ) {
        this(title, description, scheduledStart, scheduledEnd, durationMinutes,
                allowQuestionNavigation, initialStatus, initialQuestions, InterviewRoomMode.ONE_TO_ONE);
    }
}
