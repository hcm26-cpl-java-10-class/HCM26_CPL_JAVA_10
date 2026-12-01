package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewAnswerStatus;

public record SaveInterviewAnswerRequest(
        String answerText,
        InterviewAnswerStatus answerStatus
) {
}
