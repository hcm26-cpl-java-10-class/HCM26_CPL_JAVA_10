package com.example.starter_project_2025.system.rbac.useranomaly;

import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityEvent;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityOutcome;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class UserAnomalyRiskPolicy {

    public record Settings(
            long failures15Minutes,
            long failures24Hours,
            long failures7Days,
            Duration successAfterFailuresWindow,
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
            ZoneId timeZone
    ) {
        public Settings {
            if (failures15Minutes < 1 || failures24Hours < 1 || failures7Days < 1) {
                throw new IllegalArgumentException("Failure thresholds must be positive.");
            }
            if (successAfterFailuresWindow == null || successAfterFailuresWindow.isZero()
                    || successAfterFailuresWindow.isNegative()) {
                throw new IllegalArgumentException("Success-after-failures window must be positive.");
            }
            if (failure15MinutesPoints < 0 || failure24HoursPoints < 0 || failure7DaysPoints < 0
                    || multipleThresholdsBonusPoints < 0 || successAfterFailuresPoints < 0
                    || adminPrivilegePoints < 0 || outsideHoursPoints < 0) {
                throw new IllegalArgumentException("Risk point values cannot be negative.");
            }
            if (mediumSeverityScore < 1 || highSeverityScore <= mediumSeverityScore) {
                throw new IllegalArgumentException("Severity scores must satisfy 1 <= medium < high.");
            }
            if (successAfterFailuresPoints < highSeverityScore) {
                throw new IllegalArgumentException(
                        "Success-after-failures points must meet the configured High severity score.");
            }
            if (businessHoursStart < 0 || businessHoursStart > 23
                    || businessHoursEnd < 1 || businessHoursEnd > 24
                    || businessHoursStart >= businessHoursEnd) {
                throw new IllegalArgumentException("Business hours must be a non-empty same-day range.");
            }
            if (timeZone == null) {
                throw new IllegalArgumentException("A time zone is required.");
            }
        }
    }

    public record FailureCounts(long failures15Minutes, long failures24Hours, long failures7Days) {
    }

    public record SuccessAfterFailures(int failedAttempts, Instant successfulAt) {
    }

    public record Evaluation(
            boolean triggered,
            int riskScore,
            String severity,
            String triggeredRule,
            List<String> signals
    ) {
    }

    private final Settings settings;

    public UserAnomalyRiskPolicy(Settings settings) {
        this.settings = settings;
    }

    public Map<Long, SuccessAfterFailures> findRecentSuccessesAfterFailures(
            List<LoginActivityEvent> events,
            Instant now
    ) {
        Instant successCutoff = now.minus(settings.successAfterFailuresWindow());
        Map<Long, Deque<Instant>> failuresByUser = new HashMap<>();
        Map<Long, SuccessAfterFailures> matches = new HashMap<>();

        events.stream()
                .filter(event -> !event.getOccurredAt().isAfter(now))
                .sorted(Comparator.comparing(LoginActivityEvent::getOccurredAt)
                        .thenComparing(LoginActivityEvent::getId, Comparator.nullsFirst(Long::compareTo)))
                .forEach(event -> {
                    Deque<Instant> failures = failuresByUser.computeIfAbsent(
                            event.getUserId(), ignored -> new ArrayDeque<>());
                    Instant sequenceCutoff = event.getOccurredAt().minus(settings.successAfterFailuresWindow());
                    while (!failures.isEmpty() && failures.peekFirst().isBefore(sequenceCutoff)) {
                        failures.removeFirst();
                    }

                    if (event.getOutcome() == LoginActivityOutcome.FAILURE) {
                        failures.addLast(event.getOccurredAt());
                        return;
                    }

                    if (!event.getOccurredAt().isBefore(successCutoff)
                            && failures.size() >= settings.failures15Minutes()) {
                        SuccessAfterFailures previous = matches.get(event.getUserId());
                        if (previous == null || failures.size() > previous.failedAttempts()) {
                            matches.put(event.getUserId(), new SuccessAfterFailures(
                                    failures.size(), event.getOccurredAt()));
                        }
                    }
                    failures.clear();
                });
        return Map.copyOf(matches);
    }

    public long countFailuresInWindow(
            List<LoginActivityEvent> events,
            Instant endInclusive,
            Duration window
    ) {
        Instant startInclusive = endInclusive.minus(window);
        return events.stream()
                .filter(event -> event.getOutcome() == LoginActivityOutcome.FAILURE)
                .filter(event -> !event.getOccurredAt().isBefore(startInclusive)
                        && !event.getOccurredAt().isAfter(endInclusive))
                .count();
    }

    public Evaluation evaluate(
            FailureCounts failures,
            int successfulLoginFailureCount,
            boolean hasAdminRole,
            boolean accountLocked,
            Instant lastActivityAt
    ) {
        boolean failed15Minutes = failures.failures15Minutes() >= settings.failures15Minutes();
        boolean failed24Hours = failures.failures24Hours() >= settings.failures24Hours();
        boolean failed7Days = failures.failures7Days() >= settings.failures7Days();
        boolean successAfterFailures = successfulLoginFailureCount >= settings.failures15Minutes();
        boolean thresholdTriggered = failed15Minutes || failed24Hours || failed7Days;
        if (!thresholdTriggered && !successAfterFailures) {
            return new Evaluation(false, 0, "LOW", null, List.of());
        }

        List<String> signals = new ArrayList<>();
        int riskScore = 0;
        int failedThresholdCount = (failed15Minutes ? 1 : 0)
                + (failed24Hours ? 1 : 0)
                + (failed7Days ? 1 : 0);

        if (thresholdTriggered && accountLocked) {
            signals.add("Failure-threshold points were suppressed because the account is locked.");
        } else {
            if (failed15Minutes) {
                riskScore += settings.failure15MinutesPoints();
                signals.add("Exceeded 15-minute threshold (" + failures.failures15Minutes() + "/"
                        + settings.failures15Minutes() + ", +" + settings.failure15MinutesPoints() + " points).");
            }
            if (failed24Hours) {
                riskScore += settings.failure24HoursPoints();
                signals.add("Exceeded 24-hour threshold (" + failures.failures24Hours() + "/"
                        + settings.failures24Hours() + ", +" + settings.failure24HoursPoints() + " points).");
            }
            if (failed7Days) {
                riskScore += settings.failure7DaysPoints();
                signals.add("Exceeded 7-day threshold (" + failures.failures7Days() + "/"
                        + settings.failures7Days() + ", +" + settings.failure7DaysPoints() + " points).");
            }
            if (failedThresholdCount > 1) {
                riskScore += settings.multipleThresholdsBonusPoints();
                signals.add("Multiple failure thresholds exceeded (+"
                        + settings.multipleThresholdsBonusPoints() + " points).");
            }
        }

        if (successAfterFailures) {
            riskScore += settings.successAfterFailuresPoints();
            signals.add("Successful login after " + successfulLoginFailureCount
                    + " failed attempts (+" + settings.successAfterFailuresPoints() + " points).");
        }
        if (hasAdminRole) {
            riskScore += settings.adminPrivilegePoints();
            signals.add("Account has Admin privileges (+" + settings.adminPrivilegePoints() + " points).");
        }
        if (settings.outsideHoursEnabled() && isOutsideBusinessHours(lastActivityAt)) {
            riskScore += settings.outsideHoursPoints();
            signals.add("Latest activity occurred outside configured business hours ("
                    + settings.businessHoursStart() + ":00-"
                    + settings.businessHoursEnd() + ":00 "
                    + settings.timeZone().getId() + ", +"
                    + settings.outsideHoursPoints() + " points).");
        }

        String severity = riskScore >= settings.highSeverityScore()
                ? "HIGH"
                : riskScore >= settings.mediumSeverityScore() ? "MEDIUM" : "LOW";
        String triggeredRule = successAfterFailures
                ? "SUCCESS_AFTER_FAILURES"
                : failed15Minutes ? "15_MINUTES"
                : failed24Hours ? "24_HOURS" : "7_DAYS";
        return new Evaluation(true, riskScore, severity, triggeredRule, List.copyOf(signals));
    }

    public boolean isOutsideBusinessHours(Instant instant) {
        int localHour = instant.atZone(settings.timeZone()).getHour();
        return localHour < settings.businessHoursStart() || localHour >= settings.businessHoursEnd();
    }

    public Settings settings() {
        return settings;
    }
}
