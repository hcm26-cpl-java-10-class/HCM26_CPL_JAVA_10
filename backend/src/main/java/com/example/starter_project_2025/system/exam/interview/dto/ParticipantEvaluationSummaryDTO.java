package com.example.starter_project_2025.system.exam.interview.dto;

import com.example.starter_project_2025.system.exam.interview.domain.InterviewParticipantStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record ParticipantEvaluationSummaryDTO(
        Long sessionId,
        String sessionTitle,
        Long participantId,
        Long studentId,
        String studentName,
        String studentEmail,
        InterviewParticipantStatus participantStatus,
        boolean allowQuestionNavigation,
        Long activeQuestionId,
        List<Long> pushedQuestionIds,
        BigDecimal totalScore,
        BigDecimal rawEarnedScore,
        BigDecimal rawMaxScore,
        String overallFeedback,
        Instant evaluatedAt,
        List<InterviewQuestionEvaluationItemDTO> items
) {
}
