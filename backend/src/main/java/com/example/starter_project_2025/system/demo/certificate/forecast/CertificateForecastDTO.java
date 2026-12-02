package com.example.starter_project_2025.system.demo.certificate.forecast;

import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionFactor;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionRiskLevel;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class CertificateForecastDTO {

    private CertificateForecastDTO() {
    }

    public record CourseFilterOption(
            Long courseId,
            String courseName,
            long activeEnrollments
    ) {
    }

    public record IssuanceForecastPoint(
            LocalDate date,
            String label,
            String dataType,
            Integer actualIssued,
            Integer predictedIssued,
            Integer cumulativePredicted
    ) {
    }

    public record ForecastOverviewResponse(
            int horizonDays,
            Long courseId,
            long expectedCertificates,
            double expectedCertificatesWeighted,
            long atRiskLearners,
            long highRiskLearners,
            long mediumRiskLearners,
            long lowRiskLearners,
            Double averageCompletionProbability,
            Double averageCertificateProbability,
            long activeEnrollments,
            boolean sufficientData,
            String modelVersion,
            LocalDateTime calculatedAt,
            List<IssuanceForecastPoint> issuanceSeries,
            List<CourseFilterOption> courseOptions
    ) {
    }

    public record LearnerPredictionItem(
            Long enrollmentId,
            Long userId,
            String studentName,
            String studentEmail,
            String departmentName,
            Long courseId,
            String courseName,
            double progressPercent,
            int completedLessons,
            int totalLessons,
            BigDecimal examScore,
            String examStatus,
            LocalDateTime lastActivityAt,
            Long daysSinceLastActivity,
            double completionProbability,
            double certificateProbability,
            PredictionRiskLevel riskLevel,
            LocalDate predictedCompletionDate,
            String confidenceLevel,
            boolean sufficientData,
            LocalDateTime predictedAt
    ) {
    }

    public record RiskSummary(
            long total,
            long high,
            long medium,
            long low
    ) {
    }

    public record LearnerPredictionPageResponse(
            List<LearnerPredictionItem> items,
            int page,
            int size,
            long totalElements,
            int totalPages,
            RiskSummary riskSummary,
            String modelVersion
    ) {
    }

    public record ExamScoreItem(
            String category,
            Long examId,
            String title,
            BigDecimal weightPercent,
            BigDecimal score
    ) {
    }

    public record PredictionHistoryPoint(
            Long id,
            LocalDate snapshotDate,
            double completionProbability,
            double certificateProbability,
            PredictionRiskLevel riskLevel,
            LocalDate predictedCompletionDate,
            String modelVersion,
            LocalDateTime predictedAt
    ) {
    }

    public record LearnerPredictionDetailResponse(
            Long enrollmentId,
            Long userId,
            String studentName,
            String studentEmail,
            String departmentName,
            Long courseId,
            String courseName,
            LocalDateTime enrolledAt,
            double progressPercent,
            int completedLessons,
            int totalLessons,
            int remainingLessons,
            long totalStudySeconds,
            double studyHours,
            LocalDateTime lastActivityAt,
            Long daysSinceLastActivity,
            String examStatus,
            BigDecimal overallExamScore,
            boolean assessmentPlanReady,
            List<ExamScoreItem> examItems,
            double completionProbability,
            double certificateProbability,
            PredictionRiskLevel riskLevel,
            LocalDate predictedCompletionDate,
            String confidenceLevel,
            boolean sufficientData,
            String modelVersion,
            List<PredictionFactor> factors,
            List<PredictionHistoryPoint> history,
            LocalDateTime predictedAt
    ) {
    }

    public record ActionRecommendation(
            String title,
            String description,
            String priority,
            String actionType
    ) {
    }

    public record AiInsightResponse(
            Long enrollmentId,
            boolean generatedByAi,
            String providerStatus,
            String summary,
            String riskExplanation,
            List<String> keyFactors,
            List<ActionRecommendation> recommendations,
            LocalDateTime generatedAt
    ) {
    }

    public record RefreshForecastResponse(
            int processedEnrollments,
            int snapshotsSaved,
            String modelVersion,
            LocalDateTime refreshedAt
    ) {
    }

    public record ReminderRequest(
            String message
    ) {
    }

    public record ReminderResponse(
            Long enrollmentId,
            Long userId,
            String studentName,
            String courseName,
            boolean sent,
            String message,
            LocalDateTime sentAt
    ) {
    }

    public record BulkReminderRequest(
            Long courseId,
            PredictionRiskLevel riskLevel,
            List<Long> enrollmentIds,
            String message
    ) {
    }

    public record BulkReminderResponse(
            int targetedCount,
            int sentCount,
            LocalDateTime sentAt
    ) {
    }
}
