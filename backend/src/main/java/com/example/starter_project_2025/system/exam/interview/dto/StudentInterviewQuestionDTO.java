package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewQuestionStatus;

import java.time.LocalDateTime;

public record StudentInterviewQuestionDTO(
        Long id,
        Long examId,
        Long attemptId,
        String questionText,
        String questionType,
        String topic,
        int askedOrder,
        InterviewQuestionStatus status,
        LocalDateTime createdAt
) {
}
