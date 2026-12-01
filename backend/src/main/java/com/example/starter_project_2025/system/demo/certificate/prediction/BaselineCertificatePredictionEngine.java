package com.example.starter_project_2025.system.demo.certificate.prediction;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Transparent baseline rule-and-weight prediction engine implemented in Java.
 * <p>
 * Note: This is an explicit baseline heuristic model (not a trained Machine Learning model),
 * intended for deterministic, explainable forecasting until sufficient labeled cohort data
 * is collected to train a supervised ML model behind {@link CertificatePredictionEngine}.
 */
@Component
public class BaselineCertificatePredictionEngine implements CertificatePredictionEngine {

    public static final String MODEL_VERSION = "baseline-heuristic-v1.0";

    private static final double WEIGHT_PROGRESS = 0.45;
    private static final double WEIGHT_RECENCY = 0.30;
    private static final double WEIGHT_PACE = 0.15;
    private static final double WEIGHT_STUDY_TIME = 0.10;
    private static final int MAX_PREDICTABLE_DAYS = 90;

    @Override
    public String modelVersion() {
        return MODEL_VERSION;
    }

    @Override
    public PredictionResult predict(LearnerSignalSnapshot s, LocalDate asOfDate) {
        LocalDate referenceDate = asOfDate != null ? asOfDate : LocalDate.now();
        List<PredictionFactor> factors = new ArrayList<>();

        if (s.totalActiveLessons() <= 0) {
            factors.add(new PredictionFactor(
                    "NO_ACTIVE_LESSONS",
                    "Course curriculum",
                    "NEUTRAL",
                    1.0,
                    "Course has no active lessons configured yet; reliable prediction is unavailable."
            ));
            return new PredictionResult(
                    0.0,
                    0.0,
                    PredictionRiskLevel.MEDIUM,
                    null,
                    "INSUFFICIENT_DATA",
                    false,
                    MODEL_VERSION,
                    List.copyOf(factors)
            );
        }

        // 1. Lesson progress signal (0..100)
        double progressScore = clamp(s.progressPercent(), 0.0, 100.0);
        factors.add(new PredictionFactor(
                "LEARNING_PROGRESS",
                "Lesson progress",
                progressScore >= 70 ? "POSITIVE" : (progressScore < 30 ? "NEGATIVE" : "NEUTRAL"),
                WEIGHT_PROGRESS,
                String.format("%d/%d active lessons completed (%.1f%%).",
                        s.completedLessons(), s.totalActiveLessons(), progressScore)
        ));

        // 2. Recency / Inactivity signal (0..100)
        double recencyScore = computeRecencyScore(s, factors);

        // 3. Learning pace / momentum signal (0..100)
        double paceScore = computePaceScore(s, factors);

        // 4. Study time engagement signal (0..100)
        double studyScore = computeStudyTimeScore(s, factors);

        // Combine weighted completion probability
        double rawCompletion = progressScore * WEIGHT_PROGRESS
                + recencyScore * WEIGHT_RECENCY
                + paceScore * WEIGHT_PACE
                + studyScore * WEIGHT_STUDY_TIME;

        // If all lessons are already completed, completion probability reflects finished coursework
        if (s.completedLessons() >= s.totalActiveLessons()) {
            rawCompletion = Math.max(rawCompletion, 96.0);
        }

        double completionProbability = round1(clamp(rawCompletion, 2.0, 99.0));

        // 5. Adjust for certificate eligibility (assessments & grading plan)
        double certificateProbability = computeCertificateProbability(s, completionProbability, factors);

        // 6. Determine risk level
        PredictionRiskLevel riskLevel = determineRiskLevel(s, certificateProbability);

        // 7. Confidence & data sufficiency
        boolean hasActivitySignals = s.completedLessons() > 0
                || s.lastActivityAt() != null
                || s.totalStudySeconds() > 0
                || s.gradedExamCount() > 0
                || s.daysSinceEnrollment() >= 7;

        String confidenceLevel = resolveConfidence(s, hasActivitySignals);

        // 8. Predict completion date when velocity/activity is sufficient
        LocalDate predictedCompletionDate = estimateCompletionDate(s, certificateProbability, referenceDate);

        return new PredictionResult(
                completionProbability,
                certificateProbability,
                riskLevel,
                predictedCompletionDate,
                confidenceLevel,
                hasActivitySignals,
                MODEL_VERSION,
                List.copyOf(factors)
        );
    }

    private double computeRecencyScore(LearnerSignalSnapshot s, List<PredictionFactor> factors) {
        Long inactiveDays = s.daysSinceLastActivity();
        if (inactiveDays == null) {
            if (s.daysSinceEnrollment() <= 3) {
                factors.add(new PredictionFactor(
                        "RECENT_ENROLLMENT",
                        "Recent enrollment",
                        "NEUTRAL",
                        WEIGHT_RECENCY,
                        "Enrolled within the last 3 days; no lesson activity recorded yet."
                ));
                return 62.0;
            }
            if (s.daysSinceEnrollment() <= 7) {
                factors.add(new PredictionFactor(
                        "NOT_STARTED",
                        "Not started",
                        "NEGATIVE",
                        WEIGHT_RECENCY,
                        String.format("Enrolled %d days ago with no lesson activity recorded.", s.daysSinceEnrollment())
                ));
                return 38.0;
            }
            factors.add(new PredictionFactor(
                    "STALLED_NOT_STARTED",
                    "No learning activity",
                    "NEGATIVE",
                    WEIGHT_RECENCY,
                    String.format("Enrolled %d days ago and still has no recorded learning activity.", s.daysSinceEnrollment())
            ));
            return 12.0;
        }

        double score;
        String impact;
        if (inactiveDays <= 2) {
            score = 95.0;
            impact = "POSITIVE";
        } else if (inactiveDays <= 5) {
            score = 82.0;
            impact = "POSITIVE";
        } else if (inactiveDays <= 7) {
            score = 68.0;
            impact = "NEUTRAL";
        } else if (inactiveDays <= 14) {
            score = 45.0;
            impact = "NEGATIVE";
        } else if (inactiveDays <= 30) {
            score = 22.0;
            impact = "NEGATIVE";
        } else {
            score = 8.0;
            impact = "NEGATIVE";
        }

        String detail = inactiveDays == 0
                ? "Active today."
                : String.format("Last recorded learning activity was %d day(s) ago.", inactiveDays);
        factors.add(new PredictionFactor("ACTIVITY_RECENCY", "Activity recency", impact, WEIGHT_RECENCY, detail));
        return score;
    }

    private double computePaceScore(LearnerSignalSnapshot s, List<PredictionFactor> factors) {
        if (s.completedLessons() >= s.totalActiveLessons()) {
            factors.add(new PredictionFactor(
                    "LESSONS_COMPLETE",
                    "Coursework velocity",
                    "POSITIVE",
                    WEIGHT_PACE,
                    "All required active lessons have been completed."
            ));
            return 100.0;
        }

        double recentVelocity = s.recentCompletedLessons14d() / 14.0;
        long effectiveDays = Math.max(1L, s.daysSinceEnrollment());
        double overallVelocity = (double) s.completedLessons() / effectiveDays;
        double blendedVelocity = s.recentCompletedLessons14d() > 0
                ? (recentVelocity * 0.7 + overallVelocity * 0.3)
                : overallVelocity * 0.5;

        double expectedVelocity = Math.max(0.15, Math.min(1.0, s.totalActiveLessons() / 30.0));
        double paceRatio = blendedVelocity / expectedVelocity;
        double score = clamp(paceRatio * 75.0, 5.0, 100.0);

        String impact = s.recentCompletedLessons14d() >= 2 ? "POSITIVE"
                : (s.recentCompletedLessons14d() == 0 && s.daysSinceEnrollment() > 7 ? "NEGATIVE" : "NEUTRAL");
        String detail = String.format("%d lesson(s) completed in the last 14 days (%d in the last 7 days).",
                s.recentCompletedLessons14d(), s.recentCompletedLessons7d());
        factors.add(new PredictionFactor("LEARNING_PACE", "Learning pace", impact, WEIGHT_PACE, detail));
        return score;
    }

    private double computeStudyTimeScore(LearnerSignalSnapshot s, List<PredictionFactor> factors) {
        double studyHours = s.totalStudySeconds() / 3600.0;
        if (s.totalStudySeconds() <= 0) {
            if (s.completedLessons() > 0) {
                factors.add(new PredictionFactor(
                        "STUDY_TIME_NOT_TRACKED",
                        "Study time",
                        "NEUTRAL",
                        WEIGHT_STUDY_TIME,
                        "No study duration telemetry recorded; relying on lesson completion events."
                ));
                return 55.0;
            }
            factors.add(new PredictionFactor(
                    "NO_STUDY_TIME",
                    "Study time",
                    "NEGATIVE",
                    WEIGHT_STUDY_TIME,
                    "0.0 hours of study time recorded so far."
            ));
            return 15.0;
        }

        double targetSeconds = s.totalCourseDurationMinutes() > 0
                ? s.totalCourseDurationMinutes() * 60.0
                : Math.max(1, s.totalActiveLessons()) * 900.0; // 15 min/lesson baseline if duration absent
        double ratio = s.totalStudySeconds() / Math.max(600.0, targetSeconds);
        double score = clamp(35.0 + ratio * 65.0, 25.0, 100.0);

        factors.add(new PredictionFactor(
                "STUDY_TIME",
                "Study time",
                score >= 65 ? "POSITIVE" : "NEUTRAL",
                WEIGHT_STUDY_TIME,
                String.format("%.1f hour(s) of recorded study time.", studyHours)
        ));
        return score;
    }

    private double computeCertificateProbability(
            LearnerSignalSnapshot s,
            double completionProbability,
            List<PredictionFactor> factors
    ) {
        double certProb = completionProbability;
        String status = s.assessmentStatus() == null ? "NO_ASSESSMENTS" : s.assessmentStatus();

        if (!s.assessmentPlanReady()) {
            certProb = Math.min(certProb * 0.5, 45.0);
            factors.add(new PredictionFactor(
                    "ASSESSMENT_PLAN_INCOMPLETE",
                    "Course assessment plan",
                    "NEGATIVE",
                    0.25,
                    "Course grading plan is incomplete; certificate issuance is blocked until course assessments are finalized."
            ));
            return round1(clamp(certProb, 2.0, 99.0));
        }

        switch (status) {
            case "NO_ASSESSMENTS" -> {
                factors.add(new PredictionFactor(
                        "NO_REQUIRED_EXAMS",
                        "Assessment requirement",
                        "NEUTRAL",
                        0.10,
                        "Course has no graded assessments; certificate eligibility depends solely on completing all active lessons."
                ));
            }
            case "PASSED" -> {
                certProb = Math.min(99.0, completionProbability * 0.90 + 10.0);
                String scoreText = s.overallExamScore() != null
                        ? s.overallExamScore().setScale(2, RoundingMode.HALF_UP) + "/10"
                        : "Passed";
                factors.add(new PredictionFactor(
                        "ASSESSMENT_PASSED",
                        "Exam performance",
                        "POSITIVE",
                        0.25,
                        "Required course assessments passed (" + scoreText + ")."
                ));
            }
            case "FAILED" -> {
                BigDecimal score = s.overallExamScore();
                double factor = score != null && score.doubleValue() >= 4.0 ? 0.42 : 0.28;
                certProb = Math.min(42.0, completionProbability * factor);
                String scoreText = score != null
                        ? score.setScale(2, RoundingMode.HALF_UP) + "/10"
                        : "below passing threshold";
                factors.add(new PredictionFactor(
                        "ASSESSMENT_FAILED",
                        "Exam performance",
                        "NEGATIVE",
                        0.35,
                        "Course assessment grade is FAILED (" + scoreText + ", passing threshold is 5.0/10)."
                ));
            }
            case "AWAITING_RESULTS" -> {
                certProb = completionProbability * 0.92;
                factors.add(new PredictionFactor(
                        "ASSESSMENT_AWAITING_RESULTS",
                        "Exam results pending",
                        "NEUTRAL",
                        0.15,
                        "Assessments submitted and awaiting published grading results."
                ));
            }
            case "IN_PROGRESS" -> {
                if (s.averageGradedExamScore() != null) {
                    double avg = s.averageGradedExamScore().doubleValue();
                    if (avg >= 7.5) {
                        certProb = Math.min(98.0, completionProbability * 1.04);
                        factors.add(new PredictionFactor(
                                "STRONG_PARTIAL_EXAMS",
                                "Exam performance",
                                "POSITIVE",
                                0.20,
                                String.format("Average score across %d/%d graded assessments is %.2f/10.",
                                        s.gradedExamCount(), s.totalExamCount(), avg)
                        ));
                    } else if (avg >= 5.0) {
                        certProb = completionProbability * 0.93;
                        factors.add(new PredictionFactor(
                                "PASSING_PARTIAL_EXAMS",
                                "Exam performance",
                                "NEUTRAL",
                                0.20,
                                String.format("Average score across %d/%d graded assessments is %.2f/10 (remaining exams pending).",
                                        s.gradedExamCount(), s.totalExamCount(), avg)
                        ));
                    } else {
                        certProb = completionProbability * 0.62;
                        factors.add(new PredictionFactor(
                                "LOW_PARTIAL_EXAMS",
                                "Exam performance",
                                "NEGATIVE",
                                0.25,
                                String.format("Average score across %d/%d graded assessments is %.2f/10 (below 5.0/10 passing mark).",
                                        s.gradedExamCount(), s.totalExamCount(), avg)
                        ));
                    }
                } else {
                    certProb = completionProbability * 0.88;
                    factors.add(new PredictionFactor(
                            "EXAMS_NOT_GRADED_YET",
                            "Pending assessments",
                            "NEUTRAL",
                            0.15,
                            String.format("0/%d required assessments graded so far.", s.totalExamCount())
                    ));
                }
            }
            default -> {
                // Keep completionProbability as baseline
            }
        }

        // Optional supplemental signal from released StudentScore if present
        if (s.externalStudentScoreAvg() != null && "IN_PROGRESS".equals(status) && s.averageGradedExamScore() == null) {
            double ext = s.externalStudentScoreAvg().doubleValue();
            if (ext >= 7.0) {
                certProb = Math.min(97.0, certProb + 4.0);
            } else if (ext < 5.0) {
                certProb = Math.max(5.0, certProb - 6.0);
            }
        }

        return round1(clamp(certProb, 2.0, 99.0));
    }

    private PredictionRiskLevel determineRiskLevel(LearnerSignalSnapshot s, double certificateProbability) {
        boolean allLessonsDone = s.completedLessons() >= s.totalActiveLessons();
        long inactiveDays = s.daysSinceLastActivity() != null ? s.daysSinceLastActivity() : s.daysSinceEnrollment();

        if ("FAILED".equals(s.assessmentStatus()) || certificateProbability < 40.0) {
            return PredictionRiskLevel.HIGH;
        }
        if (!allLessonsDone && inactiveDays >= 14) {
            return PredictionRiskLevel.HIGH;
        }
        if (certificateProbability < 70.0 || (!allLessonsDone && inactiveDays >= 7) || !s.assessmentPlanReady()) {
            return PredictionRiskLevel.MEDIUM;
        }
        return PredictionRiskLevel.LOW;
    }

    private String resolveConfidence(LearnerSignalSnapshot s, boolean hasActivitySignals) {
        if (!hasActivitySignals) {
            return "INSUFFICIENT_DATA";
        }
        if (s.completedLessons() >= 2 && (s.recentCompletedLessons14d() > 0 || s.gradedExamCount() > 0 || s.totalStudySeconds() > 0)) {
            return "HIGH";
        }
        if (s.completedLessons() >= 1 || s.lastActivityAt() != null || s.gradedExamCount() > 0) {
            return "MEDIUM";
        }
        return "LOW";
    }

    private LocalDate estimateCompletionDate(
            LearnerSignalSnapshot s,
            double certificateProbability,
            LocalDate referenceDate
    ) {
        if (!s.assessmentPlanReady() || "FAILED".equals(s.assessmentStatus()) || certificateProbability < 35.0) {
            return null;
        }

        int remainingLessons = Math.max(0, s.totalActiveLessons() - s.completedLessons());

        // Coursework done; waiting on exams/grading
        if (remainingLessons == 0) {
            if ("AWAITING_RESULTS".equals(s.assessmentStatus())) {
                return referenceDate.plusDays(3);
            }
            if ("IN_PROGRESS".equals(s.assessmentStatus()) && certificateProbability >= 50.0) {
                return referenceDate.plusDays(7);
            }
            if ("NO_ASSESSMENTS".equals(s.assessmentStatus()) || "PASSED".equals(s.assessmentStatus())) {
                return referenceDate.plusDays(1);
            }
            return null;
        }

        // Need observable progress or recent engagement to estimate a date honestly
        if (s.completedLessons() <= 0) {
            return null;
        }
        if (s.daysSinceLastActivity() != null && s.daysSinceLastActivity() > 21 && s.recentCompletedLessons14d() == 0) {
            return null;
        }

        double recentRate = s.recentCompletedLessons14d() / 14.0;
        double overallRate = (double) s.completedLessons() / Math.max(1L, s.daysSinceEnrollment());
        double velocity = recentRate > 0 ? (recentRate * 0.65 + overallRate * 0.35) : (overallRate * 0.7);
        velocity = Math.max(velocity, 0.05);

        long estimatedDays = (long) Math.ceil(remainingLessons / velocity);

        // Add realistic exam completion buffer if required assessments remain
        if ("IN_PROGRESS".equals(s.assessmentStatus()) && s.totalExamCount() > s.gradedExamCount()) {
            estimatedDays += 3;
        } else if ("AWAITING_RESULTS".equals(s.assessmentStatus())) {
            estimatedDays += 2;
        }

        estimatedDays = Math.max(1L, estimatedDays);
        if (estimatedDays > MAX_PREDICTABLE_DAYS) {
            return null;
        }
        return referenceDate.plusDays(estimatedDays);
    }

    private static double clamp(double value, double min, double max) {
        return Math.max(min, Math.min(max, value));
    }

    private static double round1(double value) {
        return BigDecimal.valueOf(value).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }
}
