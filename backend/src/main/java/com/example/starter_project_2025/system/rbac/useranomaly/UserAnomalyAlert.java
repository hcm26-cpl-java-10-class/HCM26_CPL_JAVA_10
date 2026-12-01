package com.example.starter_project_2025.system.rbac.useranomaly;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.experimental.FieldDefaults;

import java.time.Instant;
import java.util.List;

@Entity
@Table(name = "user_anomaly_alerts", uniqueConstraints = {
        @UniqueConstraint(name = "uk_anomaly_alert_user", columnNames = "user_id")
})
@Getter
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserAnomalyAlert {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(name = "user_id", nullable = false)
    Long userId;

    @Column(nullable = false, length = 16)
    String severity;

    @Column(name = "failures_15_minutes", nullable = false)
    long failuresLast15Minutes;

    @Column(name = "failures_24_hours", nullable = false)
    long failuresLast24Hours;

    @Column(name = "failures_7_days", nullable = false)
    long failuresLast7Days;

    @Column(name = "peak_failed_15m")
    Long peakFailed15m;

    @Column(name = "peak_failed_24h")
    Long peakFailed24h;

    @Column(name = "peak_failed_7d")
    Long peakFailed7d;

    @Column(name = "peak_severity", length = 16)
    String peakSeverity;

    @Column(name = "triggered_rule", length = 32)
    String triggeredRule;

    @Column(name = "risk_score", nullable = false)
    int riskScore;

    @Column(name = "risk_signals", columnDefinition = "TEXT")
    String riskSignals;

    @Column(name = "triggered_at")
    Instant triggeredAt;

    @Column(name = "review_outcome", length = 24)
    String reviewOutcome;

    @Column(name = "review_note", length = 1000)
    String reviewNote;

    @Column(name = "successes_24_hours", nullable = false)
    long successesLast24Hours;

    @Column(name = "events_30_days", nullable = false)
    long eventsLast30Days;

    @Column(name = "threshold_15_minutes", nullable = false)
    long thresholdFailures15Minutes;

    @Column(name = "threshold_24_hours", nullable = false)
    long thresholdFailures24Hours;

    @Column(name = "threshold_7_days", nullable = false)
    long thresholdFailures7Days;

    @Column(name = "last_activity_at", nullable = false)
    Instant lastActivityAt;

    public UserAnomalyAlert(
            Long userId,
            String severity,
            long failuresLast15Minutes,
            long failuresLast24Hours,
            long failuresLast7Days,
            long successesLast24Hours,
            long eventsLast30Days,
            long thresholdFailures15Minutes,
            long thresholdFailures24Hours,
            long thresholdFailures7Days,
            Instant lastActivityAt
    ) {
        updateSnapshot(
                userId,
                severity,
                failuresLast15Minutes,
                failuresLast24Hours,
                failuresLast7Days,
                successesLast24Hours,
                eventsLast30Days,
                thresholdFailures15Minutes,
                thresholdFailures24Hours,
                thresholdFailures7Days,
                lastActivityAt
        );
        initializePeakFromExisting();
        this.triggeredAt = lastActivityAt;
    }

    public void updateSnapshot(
            Long userId,
            String severity,
            long failuresLast15Minutes,
            long failuresLast24Hours,
            long failuresLast7Days,
            long successesLast24Hours,
            long eventsLast30Days,
            long thresholdFailures15Minutes,
            long thresholdFailures24Hours,
            long thresholdFailures7Days,
            Instant lastActivityAt
    ) {
        this.userId = userId;
        this.severity = severity;
        this.failuresLast15Minutes = failuresLast15Minutes;
        this.failuresLast24Hours = failuresLast24Hours;
        this.failuresLast7Days = failuresLast7Days;
        this.successesLast24Hours = successesLast24Hours;
        this.eventsLast30Days = eventsLast30Days;
        this.thresholdFailures15Minutes = thresholdFailures15Minutes;
        this.thresholdFailures24Hours = thresholdFailures24Hours;
        this.thresholdFailures7Days = thresholdFailures7Days;
        this.lastActivityAt = lastActivityAt;
    }

    public void initializePeakFromExisting() {
        if (peakFailed15m == null) peakFailed15m = failuresLast15Minutes;
        if (peakFailed24h == null) peakFailed24h = failuresLast24Hours;
        if (peakFailed7d == null) peakFailed7d = failuresLast7Days;
        if (peakSeverity == null) {
            peakSeverity = severity;
        }
        if (triggeredRule == null) {
            triggeredRule = ruleForCounts(
                    peakFailed15m,
                    peakFailed24h,
                    peakFailed7d,
                    thresholdFailures15Minutes,
                    thresholdFailures24Hours,
                    thresholdFailures7Days
            );
        }
    }

    public void recordPeak(
            long failures15Minutes,
            long failures24Hours,
            long failures7Days,
            String currentSeverity,
            String currentRule,
            int currentRiskScore,
            String currentRiskSignals,
            Instant at
    ) {
        initializePeakFromExisting();
        long next15Minutes = Math.max(peakFailed15m, failures15Minutes);
        long next24Hours = Math.max(peakFailed24h, failures24Hours);
        long next7Days = Math.max(peakFailed7d, failures7Days);
        boolean peakRaised = next15Minutes > peakFailed15m
                || next24Hours > peakFailed24h
                || next7Days > peakFailed7d;

        peakFailed15m = next15Minutes;
        peakFailed24h = next24Hours;
        peakFailed7d = next7Days;

        boolean severityRaised = severityRank(currentSeverity) > severityRank(peakSeverity);
        if (severityRaised) peakSeverity = currentSeverity;

        boolean scoreRaised = currentRiskScore > riskScore;
        boolean signalsChanged = currentRiskScore >= riskScore
                && !java.util.Objects.equals(riskSignals, currentRiskSignals);
        if (currentRiskScore >= riskScore) {
            riskScore = currentRiskScore;
            riskSignals = currentRiskSignals;
        }

        boolean ruleRaised = ruleRank(currentRule) > ruleRank(triggeredRule);
        if (ruleRaised) triggeredRule = currentRule;
        if (peakRaised || severityRaised || scoreRaised || signalsChanged || ruleRaised || triggeredAt == null) {
            triggeredAt = at;
        }
    }

    public void recordReview(String outcome, String note) {
        this.reviewOutcome = outcome;
        this.reviewNote = note;
    }

    public List<String> effectiveRiskSignals() {
        if (riskSignals == null || riskSignals.isBlank()) return List.of();
        return java.util.Arrays.stream(riskSignals.split("\\R"))
                .filter(signal -> !signal.isBlank())
                .toList();
    }

    public String effectivePeakSeverity() {
        return peakSeverity == null ? severity : peakSeverity;
    }

    public String effectiveTriggeredRule() {
        if (triggeredRule != null) return triggeredRule;
        return ruleForCounts(
                peakFailed15m == null ? failuresLast15Minutes : peakFailed15m,
                peakFailed24h == null ? failuresLast24Hours : peakFailed24h,
                peakFailed7d == null ? failuresLast7Days : peakFailed7d,
                thresholdFailures15Minutes,
                thresholdFailures24Hours,
                thresholdFailures7Days
        );
    }

    public Instant effectiveTriggeredAt() {
        return triggeredAt;
    }

    private static String ruleForCounts(
            long failures15Minutes,
            long failures24Hours,
            long failures7Days,
            long threshold15Minutes,
            long threshold24Hours,
            long threshold7Days
    ) {
        if (failures15Minutes >= threshold15Minutes) return "15_MINUTES";
        if (failures24Hours >= threshold24Hours) return "24_HOURS";
        if (failures7Days >= threshold7Days) return "7_DAYS";
        return null;
    }

    private static int severityRank(String value) {
        if ("HIGH".equals(value)) return 3;
        if ("MEDIUM".equals(value)) return 2;
        return 1;
    }

    private static int ruleRank(String value) {
        if ("SUCCESS_AFTER_FAILURES".equals(value)) return 4;
        if ("15_MINUTES".equals(value)) return 3;
        if ("24_HOURS".equals(value)) return 2;
        if ("7_DAYS".equals(value)) return 1;
        return 0;
    }
}
