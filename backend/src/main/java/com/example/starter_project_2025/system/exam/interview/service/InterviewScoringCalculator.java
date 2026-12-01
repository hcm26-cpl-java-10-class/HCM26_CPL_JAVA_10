package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewAnswerEvaluation;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewEvaluationStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionQuestion;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Score validation and 10-point normalized total score calculation for live interviews.
 */
public final class InterviewScoringCalculator {

    private static final BigDecimal TEN = BigDecimal.TEN;

    private InterviewScoringCalculator() {
    }

    public record ScoreTotals(
            BigDecimal earnedRaw,
            BigDecimal maxRaw,
            BigDecimal normalizedOutOfTen
    ) {
    }

    public static void validateQuestionScore(BigDecimal score, BigDecimal maxScore) {
        if (score == null) {
            return;
        }
        if (score.compareTo(BigDecimal.ZERO) < 0) {
            throw new BadRequestException("Score cannot be negative");
        }
        if (maxScore != null && score.compareTo(maxScore) > 0) {
            throw new BadRequestException("Score cannot exceed maxScore (" + maxScore + ")");
        }
    }

    /**
     * Computes total score normalized to a 10-point scale: sum(score) / sum(maxScore) * 10.
     * Skipped questions are excluded from the denominator; returns null normalized score if total maxScore <= 0.
     */
    public static ScoreTotals calculate(
            List<InterviewSessionQuestion> questions,
            List<InterviewAnswerEvaluation> evaluations
    ) {
        Map<Long, InterviewAnswerEvaluation> evalByQuestionId = evaluations.stream()
                .filter(e -> e.getQuestion() != null && e.getQuestion().getId() != null)
                .collect(Collectors.toMap(
                        e -> e.getQuestion().getId(),
                        Function.identity(),
                        (first, second) -> second
                ));

        BigDecimal earned = BigDecimal.ZERO;
        BigDecimal max = BigDecimal.ZERO;

        for (InterviewSessionQuestion question : questions) {
            if (!Boolean.TRUE.equals(question.getIsActive())) {
                continue;
            }
            InterviewAnswerEvaluation eval = evalByQuestionId.get(question.getId());
            if (eval != null && eval.getEvaluationStatus() == InterviewEvaluationStatus.SKIPPED) {
                continue;
            }
            BigDecimal questionMax = question.getMaxScore() != null ? question.getMaxScore() : BigDecimal.ZERO;
            if (questionMax.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            max = max.add(questionMax);
            if (eval != null && eval.getScore() != null) {
                earned = earned.add(eval.getScore());
            }
        }

        if (max.compareTo(BigDecimal.ZERO) <= 0) {
            return new ScoreTotals(earned, BigDecimal.ZERO, null);
        }

        BigDecimal normalized = earned
                .multiply(TEN)
                .divide(max, 2, RoundingMode.HALF_UP);
        return new ScoreTotals(earned, max, normalized);
    }
}
