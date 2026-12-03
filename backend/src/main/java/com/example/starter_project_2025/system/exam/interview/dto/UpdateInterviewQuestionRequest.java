package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewQuestionStatus;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record UpdateInterviewQuestionRequest(
        @Size(max = 2000) String questionText,
        @DecimalMin("0.0") BigDecimal maxScore,
        @DecimalMin("0.0") BigDecimal score,
        InterviewQuestionStatus status,
        @Size(max = 2000) String interviewerNote
) {
}
