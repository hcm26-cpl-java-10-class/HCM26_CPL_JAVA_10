package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.system.demo.certificate.prediction.BaselineCertificatePredictionEngine;
import com.example.starter_project_2025.system.demo.certificate.prediction.LearnerSignalSnapshot;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionResult;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionRiskLevel;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class BaselineCertificatePredictionEngineTest {

    private final BaselineCertificatePredictionEngine engine = new BaselineCertificatePredictionEngine();
    private final LocalDate today = LocalDate.of(2026, 11, 25);

    @Test
    void activeHighProgressLearnerShouldBeLowRiskWithPredictedCompletionDate() {
        LearnerSignalSnapshot snapshot = new LearnerSignalSnapshot(
                10L, 100L, "Nguyen Van A", "a@test.com", "Engineering",
                1L, "Java Fundamentals",
                LocalDateTime.of(2026, 11, 1, 9, 0),
                LocalDateTime.of(2026, 11, 24, 15, 0),
                1L, 24L,
                8, 10, 80.0,
                3, 5,
                14400L, 180L,
                "PASSED", true, BigDecimal.valueOf(8.5),
                2, 2, BigDecimal.valueOf(8.5), List.of(), null
        );

        PredictionResult result = engine.predict(snapshot, today);

        assertEquals(PredictionRiskLevel.LOW, result.riskLevel());
        assertTrue(result.completionProbability() >= 75.0);
        assertTrue(result.certificateProbability() >= 75.0);
        assertNotNull(result.predictedCompletionDate());
        assertFalse(result.predictedCompletionDate().isBefore(today));
        assertTrue(result.sufficientData());
        assertEquals(BaselineCertificatePredictionEngine.MODEL_VERSION, result.modelVersion());
        assertFalse(result.factors().isEmpty());
    }

    @Test
    void failedExamShouldTriggerHighRiskEvenWhenAllLessonsCompleted() {
        LearnerSignalSnapshot snapshot = new LearnerSignalSnapshot(
                11L, 101L, "Tran Thi B", "b@test.com", "QA",
                1L, "Java Fundamentals",
                LocalDateTime.of(2026, 11, 1, 9, 0),
                LocalDateTime.of(2026, 11, 24, 15, 0),
                1L, 24L,
                10, 10, 100.0,
                2, 4,
                18000L, 180L,
                "FAILED", true, BigDecimal.valueOf(3.5),
                2, 2, BigDecimal.valueOf(3.5), List.of(), null
        );

        PredictionResult result = engine.predict(snapshot, today);

        assertEquals(PredictionRiskLevel.HIGH, result.riskLevel());
        assertTrue(result.completionProbability() >= 90.0);
        assertTrue(result.certificateProbability() <= 42.0);
        assertNull(result.predictedCompletionDate());
        assertTrue(result.factors().stream().anyMatch(f -> "ASSESSMENT_FAILED".equals(f.code())));
    }

    @Test
    void longInactivityShouldTriggerHighRisk() {
        LearnerSignalSnapshot snapshot = new LearnerSignalSnapshot(
                12L, 102L, "Le Van C", "c@test.com", "Operations",
                2L, "Spring Boot",
                LocalDateTime.of(2026, 10, 1, 9, 0),
                LocalDateTime.of(2026, 11, 5, 10, 0),
                20L, 55L,
                2, 10, 20.0,
                0, 0,
                1800L, 240L,
                "IN_PROGRESS", true, null,
                0, 2, null, List.of(), null
        );

        PredictionResult result = engine.predict(snapshot, today);

        assertEquals(PredictionRiskLevel.HIGH, result.riskLevel());
        assertTrue(result.certificateProbability() < 40.0);
    }

    @Test
    void moderateInactivityAndPartialProgressShouldBeMediumRisk() {
        LearnerSignalSnapshot snapshot = new LearnerSignalSnapshot(
                13L, 103L, "Pham Minh D", "d@test.com", "Data",
                2L, "Spring Boot",
                LocalDateTime.of(2026, 11, 1, 9, 0),
                LocalDateTime.of(2026, 11, 17, 10, 0),
                8L, 24L,
                5, 10, 50.0,
                1, 2,
                7200L, 180L,
                "IN_PROGRESS", true, null,
                1, 2, BigDecimal.valueOf(6.8), List.of(), null
        );

        PredictionResult result = engine.predict(snapshot, today);

        assertEquals(PredictionRiskLevel.MEDIUM, result.riskLevel());
        assertTrue(result.certificateProbability() >= 40.0 && result.certificateProbability() < 75.0);
    }

    @Test
    void courseWithoutActiveLessonsShouldReturnInsufficientData() {
        LearnerSignalSnapshot snapshot = new LearnerSignalSnapshot(
                14L, 104L, "Empty Course Learner", "e@test.com", null,
                3L, "Draft Course",
                LocalDateTime.of(2026, 11, 20, 9, 0),
                null,
                null, 5L,
                0, 0, 0.0,
                0, 0,
                0L, 0L,
                "NO_ASSESSMENTS", true, null,
                0, 0, null, List.of(), null
        );

        PredictionResult result = engine.predict(snapshot, today);

        assertFalse(result.sufficientData());
        assertEquals("INSUFFICIENT_DATA", result.confidenceLevel());
        assertNull(result.predictedCompletionDate());
        assertEquals(0.0, result.certificateProbability());
    }
}
