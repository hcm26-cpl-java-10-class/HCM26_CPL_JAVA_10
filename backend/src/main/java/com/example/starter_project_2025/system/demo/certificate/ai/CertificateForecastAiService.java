package com.example.starter_project_2025.system.demo.certificate.ai;

import com.example.starter_project_2025.system.demo.aicourse.AiTextClient;
import com.example.starter_project_2025.system.demo.certificate.forecast.CertificateForecastDTO.ActionRecommendation;
import com.example.starter_project_2025.system.demo.certificate.forecast.CertificateForecastDTO.AiInsightResponse;
import com.example.starter_project_2025.system.demo.certificate.prediction.LearnerSignalSnapshot;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionFactor;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionResult;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * Generates admin-readable explanations and actionable support recommendations
 * strictly grounded in the output of the deterministic Prediction Engine.
 * <p>
 * The LLM never computes or modifies probabilities, risk levels, or completion dates.
 * When the external AI provider is unavailable or unconfigured, a deterministic
 * rule-based explanation is returned so Certificate Forecast remains fully functional.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class CertificateForecastAiService {

    private static final String SYSTEM_INSTRUCTION = """
            You are an academic operations advisor assisting an LMS administrator.
            You are given verified learning metrics and pre-computed prediction results from the backend Prediction Engine.
            STRICT RULES:
            1. Never invent, recalculate, or alter the completionProbability, certificateProbability, riskLevel, or predictedCompletionDate.
            2. Base every statement strictly on the provided JSON facts. Do not fabricate exam names, scores, or dates.
            3. Provide concise, practical, non-judgmental guidance for an administrator supporting this learner.
            4. Return ONLY valid JSON matching this exact schema:
            {
              "summary": "1-2 sentence executive summary of the learner's current status",
              "riskExplanation": "2-3 sentences explaining why the prediction engine assigned this risk level and probability",
              "keyFactors": ["short factual bullet 1", "short factual bullet 2", "short factual bullet 3"],
              "recommendations": [
                {
                  "title": "Short imperative action title",
                  "description": "Concrete step grounded in the learner's data",
                  "priority": "HIGH | MEDIUM | LOW",
                  "actionType": "REMIND | REVIEW_LESSONS | EXAM_PREP | MENTOR_SUPPORT | COURSE_ADMIN"
                }
              ]
            }
            """;

    private final AiTextClient aiTextClient;

    public AiInsightResponse explain(LearnerSignalSnapshot snapshot, PredictionResult prediction) {
        if (aiTextClient != null && aiTextClient.isConfigured()) {
            try {
                String prompt = buildPromptPayload(snapshot, prediction);
                JsonNode json = aiTextClient.generateRecommendationJson(
                        SYSTEM_INSTRUCTION,
                        List.of(new AiTextClient.Turn("user", prompt))
                );
                AiInsightResponse parsed = parseAiResponse(snapshot.enrollmentId(), json);
                if (parsed != null) {
                    return parsed;
                }
            } catch (Exception ex) {
                log.warn("AI explanation unavailable for enrollment {}: {}. Using deterministic fallback.",
                        snapshot.enrollmentId(), ex.getMessage());
            }
        }
        return buildFallbackInsight(snapshot, prediction);
    }

    private String buildPromptPayload(LearnerSignalSnapshot s, PredictionResult p) {
        StringBuilder sb = new StringBuilder();
        sb.append("Learner & Course Facts:\n");
        sb.append("- Student: ").append(safe(s.studentName())).append("\n");
        sb.append("- Course: ").append(safe(s.courseName())).append("\n");
        sb.append("- Enrolled days ago: ").append(s.daysSinceEnrollment()).append("\n");
        sb.append("- Lesson progress: ").append(s.completedLessons()).append("/").append(s.totalActiveLessons())
                .append(" (").append(String.format("%.1f", s.progressPercent())).append("%)\n");
        sb.append("- Completed in last 7 days: ").append(s.recentCompletedLessons7d())
                .append(", last 14 days: ").append(s.recentCompletedLessons14d()).append("\n");
        sb.append("- Days since last activity: ")
                .append(s.daysSinceLastActivity() == null ? "No activity recorded" : s.daysSinceLastActivity()).append("\n");
        sb.append("- Recorded study hours: ").append(String.format("%.1f", s.totalStudySeconds() / 3600.0)).append("\n");
        sb.append("- Assessment status: ").append(safe(s.assessmentStatus()))
                .append(" (planReady=").append(s.assessmentPlanReady()).append(")\n");
        if (s.overallExamScore() != null) {
            sb.append("- Overall exam score: ").append(s.overallExamScore().setScale(2, RoundingMode.HALF_UP)).append("/10\n");
        } else if (s.averageGradedExamScore() != null) {
            sb.append("- Average graded exam score: ").append(s.averageGradedExamScore().setScale(2, RoundingMode.HALF_UP))
                    .append("/10 (").append(s.gradedExamCount()).append("/").append(s.totalExamCount()).append(" graded)\n");
        }

        sb.append("\nPre-computed Backend Prediction Engine Output (DO NOT ALTER):\n");
        sb.append("- Model version: ").append(p.modelVersion()).append("\n");
        sb.append("- Completion probability: ").append(p.completionProbability()).append("%\n");
        sb.append("- Certificate probability: ").append(p.certificateProbability()).append("%\n");
        sb.append("- Risk level: ").append(p.riskLevel().name()).append("\n");
        sb.append("- Confidence: ").append(p.confidenceLevel()).append("\n");
        sb.append("- Predicted completion date: ")
                .append(p.predictedCompletionDate() == null ? "Insufficient velocity/data to estimate" : p.predictedCompletionDate())
                .append("\n");
        sb.append("- Factors:\n");
        for (PredictionFactor f : p.factors()) {
            sb.append("  * [").append(f.impact()).append("] ").append(f.label()).append(": ").append(f.detail()).append("\n");
        }
        return sb.toString();
    }

    private AiInsightResponse parseAiResponse(Long enrollmentId, JsonNode json) {
        if (json == null || !json.isObject()) {
            return null;
        }
        String summary = json.path("summary").asText("").trim();
        String riskExplanation = json.path("riskExplanation").asText("").trim();
        if (summary.isEmpty() || riskExplanation.isEmpty()) {
            return null;
        }

        List<String> keyFactors = new ArrayList<>();
        JsonNode factorsNode = json.path("keyFactors");
        if (factorsNode.isArray()) {
            for (JsonNode item : factorsNode) {
                String text = item.asText("").trim();
                if (!text.isEmpty()) {
                    keyFactors.add(text);
                }
            }
        }

        List<ActionRecommendation> recommendations = new ArrayList<>();
        JsonNode recsNode = json.path("recommendations");
        if (recsNode.isArray()) {
            for (JsonNode item : recsNode) {
                String title = item.path("title").asText("").trim();
                String description = item.path("description").asText("").trim();
                if (title.isEmpty() || description.isEmpty()) {
                    continue;
                }
                String priority = normalizePriority(item.path("priority").asText("MEDIUM"));
                String actionType = normalizeActionType(item.path("actionType").asText("REMIND"));
                recommendations.add(new ActionRecommendation(title, description, priority, actionType));
            }
        }

        if (recommendations.isEmpty()) {
            return null;
        }

        return new AiInsightResponse(
                enrollmentId,
                true,
                "AI_GENERATED",
                summary,
                riskExplanation,
                List.copyOf(keyFactors),
                List.copyOf(recommendations),
                LocalDateTime.now()
        );
    }

    public AiInsightResponse buildFallbackInsight(LearnerSignalSnapshot s, PredictionResult p) {
        int remainingLessons = Math.max(0, s.totalActiveLessons() - s.completedLessons());

        String summary = switch (p.riskLevel()) {
            case HIGH -> String.format(
                    "%s is at high risk of not earning the certificate for %s (%.1f%% certificate probability, %.1f%% lesson progress).",
                    safe(s.studentName()), safe(s.courseName()), p.certificateProbability(), s.progressPercent()
            );
            case MEDIUM -> String.format(
                    "%s shows moderate risk in %s (%.1f%% certificate probability) and would benefit from proactive follow-up.",
                    safe(s.studentName()), safe(s.courseName()), p.certificateProbability()
            );
            case LOW -> String.format(
                    "%s is on track to complete %s with %.1f%% certificate probability (%d/%d lessons completed).",
                    safe(s.studentName()), safe(s.courseName()), p.certificateProbability(),
                    s.completedLessons(), s.totalActiveLessons()
            );
        };

        StringBuilder explanation = new StringBuilder();
        explanation.append(String.format(
                "The baseline engine (%s) calculated %.1f%% completion probability and %.1f%% certificate probability (%s risk). ",
                p.modelVersion(), p.completionProbability(), p.certificateProbability(), p.riskLevel().name()
        ));
        if (!p.sufficientData()) {
            explanation.append("Limited activity telemetry is currently available for this enrollment. ");
        } else if (s.daysSinceLastActivity() != null && s.daysSinceLastActivity() >= 7) {
            explanation.append(String.format("The learner has been inactive for %d day(s) with %d active lesson(s) remaining. ",
                    s.daysSinceLastActivity(), remainingLessons));
        } else {
            explanation.append(String.format("The learner completed %d/%d active lessons (%d in the last 14 days). ",
                    s.completedLessons(), s.totalActiveLessons(), s.recentCompletedLessons14d()));
        }
        if ("FAILED".equals(s.assessmentStatus())) {
            explanation.append("Current course assessment status is FAILED, which blocks certificate issuance until passing criteria are met.");
        } else if (!s.assessmentPlanReady()) {
            explanation.append("The course assessment plan is currently incomplete, preventing automatic certificate issuance.");
        } else if (p.predictedCompletionDate() != null) {
            explanation.append("At the current pace, estimated completion is around ").append(p.predictedCompletionDate()).append(".");
        }

        List<String> keyFactors = p.factors().stream()
                .map(f -> f.label() + ": " + f.detail())
                .limit(5)
                .toList();

        List<ActionRecommendation> recommendations = new ArrayList<>();

        if (!s.assessmentPlanReady()) {
            recommendations.add(new ActionRecommendation(
                    "Finalize course assessment weights",
                    "Ensure all linked assessments in " + safe(s.courseName()) + " are active and total 100% weight so eligible learners can receive certificates.",
                    "HIGH",
                    "COURSE_ADMIN"
            ));
        }

        if ("FAILED".equals(s.assessmentStatus())) {
            String scoreStr = s.overallExamScore() != null
                    ? s.overallExamScore().setScale(2, RoundingMode.HALF_UP) + "/10"
                    : "below 5.0/10";
            recommendations.add(new ActionRecommendation(
                    "Schedule exam review & retake guidance",
                    "Learner's current grade is " + scoreStr + ". Recommend targeted revision on weak assessment items before re-attempting.",
                    "HIGH",
                    "EXAM_PREP"
            ));
        } else if ("IN_PROGRESS".equals(s.assessmentStatus()) && s.averageGradedExamScore() != null
                && s.averageGradedExamScore().doubleValue() < 5.5) {
            recommendations.add(new ActionRecommendation(
                    "Provide early assessment coaching",
                    String.format("Average graded exam score is %.2f/10. Share practice materials before upcoming weighted assessments.",
                            s.averageGradedExamScore().doubleValue()),
                    "HIGH",
                    "EXAM_PREP"
            ));
        }

        if (s.daysSinceLastActivity() == null && s.daysSinceEnrollment() >= 5) {
            recommendations.add(new ActionRecommendation(
                    "Send onboarding check-in reminder",
                    String.format("Enrolled %d days ago with no lesson started. Send a reminder with a direct link to the first lesson.",
                            s.daysSinceEnrollment()),
                    "HIGH",
                    "REMIND"
            ));
        } else if (s.daysSinceLastActivity() != null && s.daysSinceLastActivity() >= 14 && remainingLessons > 0) {
            recommendations.add(new ActionRecommendation(
                    "Reach out for inactivity support",
                    String.format("No activity for %d days with %d lesson(s) left. Follow up to identify blockers and agree on a recovery plan.",
                            s.daysSinceLastActivity(), remainingLessons),
                    "HIGH",
                    "MENTOR_SUPPORT"
            ));
        } else if (s.daysSinceLastActivity() != null && s.daysSinceLastActivity() >= 7 && remainingLessons > 0) {
            recommendations.add(new ActionRecommendation(
                    "Send progress continuation reminder",
                    String.format("Learner has been away for %d days. A timely nudge can restore momentum across the remaining %d lesson(s).",
                            s.daysSinceLastActivity(), remainingLessons),
                    "MEDIUM",
                    "REMIND"
            ));
        }

        if (remainingLessons > 0 && remainingLessons <= 3 && s.completedLessons() > 0) {
            recommendations.add(new ActionRecommendation(
                    "Encourage completion of final lessons",
                    String.format("Only %d active lesson(s) remain. Prompt the learner to finish the final section to unlock certificate eligibility.",
                            remainingLessons),
                    "MEDIUM",
                    "REVIEW_LESSONS"
            ));
        } else if (remainingLessons > 0 && recommendations.isEmpty()) {
            recommendations.add(new ActionRecommendation(
                    "Maintain weekly learning cadence",
                    String.format("%d active lesson(s) remain. Keep monitoring weekly progress toward completion.", remainingLessons),
                    "LOW",
                    "REVIEW_LESSONS"
            ));
        }

        if ("AWAITING_RESULTS".equals(s.assessmentStatus())) {
            recommendations.add(new ActionRecommendation(
                    "Publish pending exam grades",
                    "Learner has submitted assessments awaiting grading/release. Finalizing grades will determine certificate issuance.",
                    "MEDIUM",
                    "COURSE_ADMIN"
            ));
        }

        if (recommendations.isEmpty()) {
            recommendations.add(new ActionRecommendation(
                    "Monitor progress to completion",
                    "Learner is progressing well. No urgent intervention is required at this time.",
                    "LOW",
                    "REMIND"
            ));
        }

        return new AiInsightResponse(
                s.enrollmentId(),
                false,
                "FALLBACK_RULE_BASED",
                summary,
                explanation.toString().trim(),
                keyFactors,
                List.copyOf(recommendations),
                LocalDateTime.now()
        );
    }

    private static String normalizePriority(String raw) {
        if (raw == null) return "MEDIUM";
        String upper = raw.trim().toUpperCase();
        return switch (upper) {
            case "HIGH", "MEDIUM", "LOW" -> upper;
            default -> "MEDIUM";
        };
    }

    private static String normalizeActionType(String raw) {
        if (raw == null) return "REMIND";
        String upper = raw.trim().toUpperCase();
        return switch (upper) {
            case "REMIND", "REVIEW_LESSONS", "EXAM_PREP", "MENTOR_SUPPORT", "COURSE_ADMIN" -> upper;
            default -> "REMIND";
        };
    }

    private static String safe(String value) {
        return value == null || value.isBlank() ? "N/A" : value.trim();
    }
}
