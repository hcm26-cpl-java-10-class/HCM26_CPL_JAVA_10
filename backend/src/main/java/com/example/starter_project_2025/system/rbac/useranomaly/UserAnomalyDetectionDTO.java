package com.example.starter_project_2025.system.rbac.useranomaly;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Instant;
import java.util.List;

public record UserAnomalyDetectionDTO(
        Instant analyzedAt,
        int lookbackDays,
        int observedAccounts,
        long totalLockoutsLast30Days,
        long currentlyLockedAccounts,
        int flaggedAccounts,
        Thresholds thresholds,
        RiskScoring riskScoring,
        ReviewStats reviewStats,
        List<Candidate> candidates,
        AiAnalysis aiAnalysis
) {
    public record Thresholds(
            long failures15Minutes,
            long failures24Hours,
            long failures7Days,
            long successAfterFailuresWindowMinutes
    ) {
    }

    public record RiskScoring(
            int failure15MinutesPoints,
            int failure24HoursPoints,
            int failure7DaysPoints,
            int multipleThresholdsBonusPoints,
            int successAfterFailuresPoints,
            int adminPrivilegePoints,
            int outsideHoursPoints,
            int mediumSeverityScore,
            int highSeverityScore,
            boolean outsideHoursEnabled,
            int businessHoursStart,
            int businessHoursEnd,
            String timeZone
    ) {
    }

    public record ReviewStats(long realThreatLast30Days, long falseAlarmLast30Days) {
    }

    public record Candidate(
            Long userId,
            String email,
            String fullName,
            String severity,
            int riskScore,
            boolean accountLocked,
            String accountLockStatus,
            int loginLockoutCount,
            long lockoutsLast30Days,
            boolean canResetPassword,
            long peakFailed15Minutes,
            long peakFailed24Hours,
            long peakFailed7Days,
            long currentFailuresLast15Minutes,
            long currentFailuresLast24Hours,
            long currentFailuresLast7Days,
            String triggeredRule,
            Instant triggeredAt,
            long successesLast24Hours,
            long eventsLast30Days,
            Instant lastActivityAt,
            boolean reviewed,
            Instant reviewedAt,
            String reviewedBy,
            String reviewOutcome,
            String reviewNote,
            List<String> signals,
            Long alertId
    ) {
        @JsonProperty("failuresLast15Minutes")
        public long failuresLast15Minutes() {
            return peakFailed15Minutes;
        }

        @JsonProperty("failuresLast24Hours")
        public long failuresLast24Hours() {
            return peakFailed24Hours;
        }

        @JsonProperty("failuresLast7Days")
        public long failuresLast7Days() {
            return peakFailed7Days;
        }
    }

    public record AiAnalysis(String summary, List<String> highlights, List<String> recommendations) {
    }
}
