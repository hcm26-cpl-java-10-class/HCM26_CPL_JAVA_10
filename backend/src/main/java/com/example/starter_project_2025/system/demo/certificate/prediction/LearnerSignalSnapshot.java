package com.example.starter_project_2025.system.demo.certificate.prediction;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Immutable snapshot of real learning signals extracted from database records
 * for a single active, uncertified course enrollment.
 */
public record LearnerSignalSnapshot(
        Long enrollmentId,
        Long userId,
        String studentName,
        String studentEmail,
        String departmentName,
        Long courseId,
        String courseName,
        LocalDateTime enrolledAt,
        LocalDateTime lastActivityAt,
        Long daysSinceLastActivity,
        long daysSinceEnrollment,
        int completedLessons,
        int totalActiveLessons,
        double progressPercent,
        int recentCompletedLessons7d,
        int recentCompletedLessons14d,
        long totalStudySeconds,
        long totalCourseDurationMinutes,
        String assessmentStatus,
        boolean assessmentPlanReady,
        BigDecimal overallExamScore,
        int gradedExamCount,
        int totalExamCount,
        BigDecimal averageGradedExamScore,
        List<ExamSignal> examSignals,
        BigDecimal externalStudentScoreAvg
) {
    public record ExamSignal(
            String category,
            Long examId,
            String title,
            BigDecimal weightPercent,
            BigDecimal score
    ) {
    }
}
