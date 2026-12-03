package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewAnswerEvaluation;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewEvaluationStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionQuestion;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class InterviewScoringCalculatorTest {

    private InterviewSessionQuestion question(long id, String maxScore) {
        InterviewSessionQuestion q = new InterviewSessionQuestion();
        q.setId(id);
        q.setQuestionText("Q" + id);
        q.setMaxScore(new BigDecimal(maxScore));
        q.setIsActive(true);
        return q;
    }

    private InterviewAnswerEvaluation eval(InterviewSessionQuestion q, String score, InterviewEvaluationStatus status) {
        InterviewAnswerEvaluation e = new InterviewAnswerEvaluation();
        e.setQuestion(q);
        e.setScore(score != null ? new BigDecimal(score) : null);
        e.setEvaluationStatus(status);
        e.setIsActive(true);
        return e;
    }

    @Test
    void validateScoreRejectsNegativeAndAboveMax() {
        assertThrows(BadRequestException.class,
                () -> InterviewScoringCalculator.validateQuestionScore(new BigDecimal("-0.5"), BigDecimal.TEN));
        assertThrows(BadRequestException.class,
                () -> InterviewScoringCalculator.validateQuestionScore(new BigDecimal("10.5"), BigDecimal.TEN));
        assertDoesNotThrow(
                () -> InterviewScoringCalculator.validateQuestionScore(new BigDecimal("10.0"), BigDecimal.TEN));
    }

    @Test
    void calculateNormalizesWeightedQuestionsToTenPointScale() {
        InterviewSessionQuestion q1 = question(1L, "10.00");
        InterviewSessionQuestion q2 = question(2L, "20.00");
        InterviewSessionQuestion q3 = question(3L, "10.00");

        var totals = InterviewScoringCalculator.calculate(
                List.of(q1, q2, q3),
                List.of(
                        eval(q1, "8.00", InterviewEvaluationStatus.GRADED),
                        eval(q2, "15.00", InterviewEvaluationStatus.GRADED),
                        eval(q3, null, InterviewEvaluationStatus.SKIPPED)
                )
        );

        assertEquals(new BigDecimal("23.00"), totals.earnedRaw());
        assertEquals(new BigDecimal("30.00"), totals.maxRaw());
        assertEquals(new BigDecimal("7.67"), totals.normalizedOutOfTen());
    }

    @Test
    void calculateReturnsNullWhenMaxScoreIsZero() {
        InterviewSessionQuestion q1 = question(1L, "0.00");
        var totals = InterviewScoringCalculator.calculate(List.of(q1), List.of());

        assertEquals(BigDecimal.ZERO, totals.maxRaw());
        assertNull(totals.normalizedOutOfTen());
    }
}
