package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewQuestionStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record InterviewQuestionDTO(
        Long id,
        Long examId,
        Long attemptId,
        Long sourceQuestionId,
        String questionText,
        String questionType,
        String topic,
        int askedOrder,
        BigDecimal maxScore,
        BigDecimal score,
        InterviewQuestionStatus status,
        String interviewerNote,
        LocalDateTime createdAt
) {
}
