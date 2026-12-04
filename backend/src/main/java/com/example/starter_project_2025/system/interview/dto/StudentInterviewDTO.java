package com.example.starter_project_2025.system.interview.dto;

import com.example.starter_project_2025.system.interview.domain.InterviewSessionStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record StudentInterviewDTO(
        Long id,
        String interviewTypeName,
        String interviewerName,
        LocalDateTime startsAt,
        String timeZone,
        String meetingUrl,
        InterviewSessionStatus status,
        boolean feedbackPublished,
        String overallFeedback,
        String recommendation,
        List<PublishedCriterionDTO> scores) {

    public record PublishedCriterionDTO(
            String competencyName,
            BigDecimal score,
            BigDecimal weight,
            Integer maxScore,
            String feedback) {
    }
}
