package com.example.starter_project_2025.system.rbac.useranomaly;

import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityAggregate;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityEventRepository;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityOutcome;
import com.example.starter_project_2025.system.auth.loginactivity.LoginLockoutEventRepository;
import com.example.starter_project_2025.system.demo.aicourse.AiTextClient;
import com.example.starter_project_2025.system.notification.SuspiciousLoginNotificationPublisher;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserLockReason;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserAnomalyDetectionService {

    private static final String SYSTEM_INSTRUCTION = """
            You analyze aggregate login security metrics for an education platform.
            Use only the supplied counts. Do not infer identity, location, intent, or causes.
            Do not recommend automatic account locking. Write concise, neutral English.
            Return JSON exactly as:
            {"summary":"short evidence-based summary","highlights":["observation"],"recommendations":["manual review action"]}
            Return at most 4 highlights and 4 recommendations. If no accounts were flagged, say so clearly.
            """;

    private static final int LOOKBACK_DAYS = 30;

    private final LoginActivityEventRepository eventRepository;
    private final LoginLockoutEventRepository lockoutEventRepository;
    private final UserAnomalyAlertRepository alertRepository;
    private final UserAnomalyReviewEventRepository reviewEventRepository;
    private final UserRepository userRepository;
    private final SuspiciousLoginNotificationPublisher notificationPublisher;
    private final AiTextClient aiTextClient;
    private final ObjectMapper objectMapper;

    @Value("${app.security.user-anomaly.failure-threshold-15m:5}")
    private long failureThreshold15Minutes;

    @Value("${app.security.user-anomaly.failure-threshold-24h:10}")
    private long failureThreshold24Hours;

    @Value("${app.security.user-anomaly.failure-threshold-7d:20}")
    private long failureThreshold7Days;

    @Transactional
    public UserAnomalyDetectionDTO detect() {
        return detectAt(Instant.now());
    }

    public LoginActivityTimelineDTO getActivityTimeline(Long userId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, 100));
        Page<com.example.starter_project_2025.system.auth.loginactivity.LoginActivityEvent> events =
                eventRepository.findByUserIdAndOccurredAtAfterOrderByOccurredAtDesc(
                        userId,
                        Instant.now().minus(Duration.ofDays(LOOKBACK_DAYS)),
                        PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "occurredAt"))
                );
        return new LoginActivityTimelineDTO(
                events.getContent().stream()
                        .map(event -> new LoginActivityTimelineDTO.Event(
                                event.getId(),
                                event.getOccurredAt(),
                                event.getOutcome()
                        ))
                        .toList(),
                events.getNumber(),
                events.getSize(),
                events.getTotalElements(),
                events.getTotalPages()
        );
    }

    @Transactional
    public UserAnomalyReviewDTO markReviewed(Long userId, Long reviewerId, String reviewerEmail) {
        Instant reviewedThrough = eventRepository.findFirstByUserIdOrderByOccurredAtDesc(userId)
                .map(event -> event.getOccurredAt())
                .orElseGet(() -> alertRepository.findFirstByUserId(userId)
                        .map(UserAnomalyAlert::getLastActivityAt)
                        .orElseThrow(() -> new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "No login activity or anomaly alert was found for this account."
                        )));
        Instant reviewedAt = Instant.now();
        UserAnomalyReviewEvent review = reviewEventRepository.save(new UserAnomalyReviewEvent(
                userId,
                reviewerId,
                reviewerEmail,
                reviewedAt,
                reviewedThrough
        ));
        return new UserAnomalyReviewDTO(
                review.getUserId(),
                review.getReviewedAt(),
                review.getReviewedThrough(),
                review.getReviewedByEmail()
        );
    }

    @Transactional
    public UserAnomalyDetectionDTO analyze() {
        UserAnomalyDetectionDTO report = detectAt(Instant.now());

        JsonNode response = aiTextClient.generateJson(
                SYSTEM_INSTRUCTION,
                List.of(new AiTextClient.Turn(
                        "user",
                        objectMapper.valueToTree(toAggregatePayload(report)).toPrettyString()
                )),
                AiTextClient.ANALYSIS_TEMPERATURE
        );
        String summary = response.path("summary").asText("").trim();
        if (summary.isBlank()) {
            throw new IllegalStateException("AI abnormal-user analysis did not include a summary.");
        }

        return withAnalysis(report, new UserAnomalyDetectionDTO.AiAnalysis(
                summary,
                readTextList(response.path("highlights")),
                readTextList(response.path("recommendations"))
        ));
    }

    private UserAnomalyDetectionDTO detectAt(Instant now) {
        List<LoginActivityAggregate> aggregates = eventRepository.aggregateSince(
                LoginActivityOutcome.FAILURE,
                LoginActivityOutcome.SUCCESS,
                now.minus(Duration.ofMinutes(15)),
                now.minus(Duration.ofHours(24)),
                now.minus(Duration.ofDays(7)),
                now.minus(Duration.ofDays(LOOKBACK_DAYS))
        );
        Map<Long, UserAnomalyAlert> alertsByUser = new HashMap<>();
        alertRepository.findAll().forEach(alert -> alertsByUser.put(alert.getUserId(), alert));
        Instant thirtyDaysAgo = now.minus(Duration.ofDays(LOOKBACK_DAYS));
        Map<Long, Long> lockoutsByUser = new HashMap<>();
        lockoutEventRepository.countByUserSince(thirtyDaysAgo)
                .forEach(row -> lockoutsByUser.put(((Number) row[0]).longValue(), ((Number) row[1]).longValue()));
        List<Long> userIds = java.util.stream.Stream.concat(
                        aggregates.stream().map(LoginActivityAggregate::userId),
                        alertsByUser.keySet().stream()
                )
                .distinct()
                .toList();
        Map<Long, User> usersById = new HashMap<>();
        userRepository.findAllById(userIds).forEach(user -> usersById.put(user.getId(), user));
        Map<Long, UserAnomalyReviewEvent> latestReviews = new HashMap<>();
        if (!userIds.isEmpty()) {
            reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(userIds)
                    .forEach(review -> latestReviews.putIfAbsent(review.getUserId(), review));
        }

        java.util.Set<Long> aggregatedUserIds = new java.util.HashSet<>();
        Map<Long, FailureCounts> currentFailuresByUser = new HashMap<>();
        for (LoginActivityAggregate aggregate : aggregates) {
            aggregatedUserIds.add(aggregate.userId());
            long failures15Minutes = value(aggregate.failuresLast15Minutes());
            long failures24Hours = value(aggregate.failuresLast24Hours());
            long failures7Days = value(aggregate.failuresLast7Days());
            currentFailuresByUser.put(
                    aggregate.userId(),
                    new FailureCounts(failures15Minutes, failures24Hours, failures7Days)
            );
            User user = usersById.get(aggregate.userId());
            if (user == null) {
                continue;
            }
            boolean currentlyFlagged = !buildSignals(
                    failures15Minutes,
                    failures24Hours,
                    failures7Days,
                    failureThreshold15Minutes,
                    failureThreshold24Hours,
                    failureThreshold7Days
            ).isEmpty();

            UserAnomalyAlert alert = alertsByUser.get(aggregate.userId());
            if (alert == null && !currentlyFlagged) {
                continue;
            }
            boolean newlyCreated = alert == null;
            boolean severityIncreased = false;
            String severity = severityFor(
                    failures15Minutes,
                    failures24Hours,
                    failures7Days
            );
            if (alert == null) {
                alert = new UserAnomalyAlert(
                        aggregate.userId(),
                        severity,
                        failures15Minutes,
                        failures24Hours,
                        failures7Days,
                        value(aggregate.successesLast24Hours()),
                        value(aggregate.eventsLast30Days()),
                        failureThreshold15Minutes,
                        failureThreshold24Hours,
                        failureThreshold7Days,
                        aggregate.lastActivityAt()
                );
            } else {
                String previousPeakSeverity = alert.effectivePeakSeverity();
                alert.initializePeakFromExisting();
                UserAnomalyReviewEvent review = latestReviews.get(aggregate.userId());
                boolean alertIsNew = review == null
                        || review.getReviewedThrough().isBefore(aggregate.lastActivityAt());
                String triggeredRule = triggeredRuleFor(
                        failures15Minutes,
                        failures24Hours,
                        failures7Days
                );
                if (alertIsNew && currentlyFlagged) {
                    alert.recordPeak(
                            failures15Minutes,
                            failures24Hours,
                            failures7Days,
                            severity,
                            triggeredRule,
                            aggregate.lastActivityAt()
                    );
                    severityIncreased = severityRank(alert.effectivePeakSeverity())
                            > severityRank(previousPeakSeverity);
                }
                alert.updateSnapshot(
                        aggregate.userId(),
                        severity,
                        failures15Minutes,
                        failures24Hours,
                        failures7Days,
                        value(aggregate.successesLast24Hours()),
                        value(aggregate.eventsLast30Days()),
                        failureThreshold15Minutes,
                        failureThreshold24Hours,
                        failureThreshold7Days,
                        aggregate.lastActivityAt()
                );
            }
            alertRepository.save(alert);
            if (newlyCreated || severityIncreased) {
                String fullName = user.getFirstName() == null
                        ? ""
                        : user.getFirstName() + (user.getLastName() == null ? "" : " " + user.getLastName());
                notificationPublisher.publishAfterCommit(
                        alert.getId(),
                        user.getId(),
                        fullName,
                        user.getEmail(),
                        alert.effectivePeakSeverity()
                );
            }
            alertsByUser.put(aggregate.userId(), alert);
        }

        for (UserAnomalyAlert alert : alertsByUser.values()) {
            if (aggregatedUserIds.contains(alert.getUserId())) {
                continue;
            }
            alert.initializePeakFromExisting();
            alert.updateSnapshot(
                    alert.getUserId(),
                    "LOW",
                    0,
                    0,
                    0,
                    0,
                    0,
                    failureThreshold15Minutes,
                    failureThreshold24Hours,
                    failureThreshold7Days,
                    alert.getLastActivityAt()
            );
            alertRepository.save(alert);
        }

        List<UserAnomalyDetectionDTO.Candidate> candidates = alertsByUser.values().stream()
                .filter(alert -> usersById.containsKey(alert.getUserId()))
                .map(alert -> toCandidate(
                        alert,
                        usersById.get(alert.getUserId()),
                        latestReviews.get(alert.getUserId()),
                        now,
                        lockoutsByUser.getOrDefault(alert.getUserId(), 0L),
                        currentFailuresByUser.getOrDefault(alert.getUserId(), new FailureCounts(0, 0, 0))
                ))
                .sorted(Comparator
                        .comparingInt((UserAnomalyDetectionDTO.Candidate candidate) ->
                                "HIGH".equals(candidate.severity()) ? 0
                                        : "MEDIUM".equals(candidate.severity()) ? 1 : 2)
                        .thenComparing(Comparator.comparingLong(
                                UserAnomalyDetectionDTO.Candidate::peakFailed7Days).reversed()))
                .toList();

        int observedAccounts = (int) aggregates.stream()
                .map(LoginActivityAggregate::userId)
                .filter(usersById::containsKey)
                .distinct()
                .count();
        return new UserAnomalyDetectionDTO(
                now,
                LOOKBACK_DAYS,
                observedAccounts,
                lockoutEventRepository.countByLockedAtAfter(thirtyDaysAgo),
                userRepository.countCurrentlyLockedAccounts(now),
                candidates.size(),
                thresholds(),
                candidates,
                null
        );
    }

    private UserAnomalyDetectionDTO.Candidate toCandidate(
            UserAnomalyAlert alert,
            User user,
            UserAnomalyReviewEvent review,
            Instant now,
            long lockoutsLast30Days,
            FailureCounts currentFailures
    ) {
        String fullName = user.getFirstName() == null
                ? ""
                : user.getFirstName() + (user.getLastName() == null ? "" : " " + user.getLastName());

        String triggeredRule = alert.effectiveTriggeredRule();
        long peak15Minutes = alert.getPeakFailed15m() == null
                ? alert.getFailuresLast15Minutes() : alert.getPeakFailed15m();
        long peak24Hours = alert.getPeakFailed24h() == null
                ? alert.getFailuresLast24Hours() : alert.getPeakFailed24h();
        long peak7Days = alert.getPeakFailed7d() == null
                ? alert.getFailuresLast7Days() : alert.getPeakFailed7d();
        List<String> signals = List.of(triggeredRule == null
                ? "Trigger details are unavailable for this legacy alert."
                : triggeredSignal(alert, triggeredRule, peak15Minutes, peak24Hours, peak7Days));
        String lockStatus = lockStatus(user, now);

        return new UserAnomalyDetectionDTO.Candidate(
                user.getId(),
                user.getEmail(),
                fullName,
                alert.effectivePeakSeverity(),
                !"UNLOCKED".equals(lockStatus),
                lockStatus,
                user.getFailedLoginLockoutCount() == null ? 0 : user.getFailedLoginLockoutCount(),
                lockoutsLast30Days,
                user.getDateOfBirth() != null,
                peak15Minutes,
                peak24Hours,
                peak7Days,
                currentFailures.failures15Minutes(),
                currentFailures.failures24Hours(),
                currentFailures.failures7Days(),
                triggeredRule,
                alert.effectiveTriggeredAt(),
                alert.getSuccessesLast24Hours(),
                alert.getEventsLast30Days(),
                alert.getLastActivityAt(),
                review != null && !review.getReviewedThrough().isBefore(alert.getLastActivityAt()),
                review == null ? null : review.getReviewedAt(),
                review == null ? null : review.getReviewedByEmail(),
                signals,
                alert.getId()
        );
    }

    private String lockStatus(User user, Instant now) {
        if (Boolean.TRUE.equals(user.getLocked())) {
            if (user.getLockReason() == UserLockReason.ADMIN) return "ADMIN";
            if (user.getLockReason() == UserLockReason.LOGIN_PROTECTION) return "LOGIN_PROTECTION";
            return "LOCKED_UNKNOWN";
        }
        if (user.getTemporaryLockedUntil() != null && user.getTemporaryLockedUntil().isAfter(now)) {
            return "TEMPORARY";
        }
        return "UNLOCKED";
    }

    private String triggeredSignal(
            UserAnomalyAlert alert,
            String rule,
            long peak15Minutes,
            long peak24Hours,
            long peak7Days
    ) {
        return switch (rule) {
            case "15_MINUTES" -> "Exceeded 15-minute threshold (" + peak15Minutes + "/"
                    + alert.getThresholdFailures15Minutes() + ").";
            case "24_HOURS" -> "Exceeded 24-hour threshold (" + peak24Hours + "/"
                    + alert.getThresholdFailures24Hours() + ").";
            case "7_DAYS" -> "Exceeded 7-day threshold (" + peak7Days + "/"
                    + alert.getThresholdFailures7Days() + ").";
            default -> "Trigger details are unavailable for this legacy alert.";
        };
    }

    private String triggeredRuleFor(long failures15Minutes, long failures24Hours, long failures7Days) {
        if (failures15Minutes >= failureThreshold15Minutes) return "15_MINUTES";
        if (failures24Hours >= failureThreshold24Hours) return "24_HOURS";
        if (failures7Days >= failureThreshold7Days) return "7_DAYS";
        return null;
    }

    private record FailureCounts(long failures15Minutes, long failures24Hours, long failures7Days) {
    }

    private List<String> buildSignals(
            long failures15Minutes,
            long failures24Hours,
            long failures7Days,
            long threshold15Minutes,
            long threshold24Hours,
            long threshold7Days
    ) {
        List<String> signals = new ArrayList<>();
        if (failures15Minutes >= threshold15Minutes) {
            signals.add("Exceeded 15-minute threshold (" + failures15Minutes + "/" + threshold15Minutes + ").");
        }
        if (failures24Hours >= threshold24Hours) {
            signals.add("Exceeded 24-hour threshold (" + failures24Hours + "/" + threshold24Hours + ").");
        }
        if (failures7Days >= threshold7Days) {
            signals.add("Exceeded 7-day threshold (" + failures7Days + "/" + threshold7Days + ").");
        }
        return List.copyOf(signals);
    }

    private String severityFor(long failures15Minutes, long failures24Hours, long failures7Days) {
        if (failures15Minutes >= failureThreshold15Minutes) {
            return "HIGH";
        }
        if (failures24Hours >= failureThreshold24Hours || failures7Days >= failureThreshold7Days) {
            return "MEDIUM";
        }
        return "LOW";
    }

    private int severityRank(String value) {
        if ("HIGH".equals(value)) return 3;
        if ("MEDIUM".equals(value)) return 2;
        return 1;
    }

    private UserAnomalyDetectionDTO.Thresholds thresholds() {
        return new UserAnomalyDetectionDTO.Thresholds(
                failureThreshold15Minutes,
                failureThreshold24Hours,
                failureThreshold7Days
        );
    }

    private Map<String, Object> toAggregatePayload(UserAnomalyDetectionDTO report) {
        long highRisk = report.candidates().stream()
                .filter(candidate -> "HIGH".equals(candidate.severity()))
                .count();
        long triggered15Minute = report.candidates().stream()
                .filter(candidate -> candidate.peakFailed15Minutes() >= failureThreshold15Minutes)
                .count();
        long triggered24Hour = report.candidates().stream()
                .filter(candidate -> candidate.peakFailed24Hours() >= failureThreshold24Hours)
                .count();
        long triggered7Day = report.candidates().stream()
                .filter(candidate -> candidate.peakFailed7Days() >= failureThreshold7Days)
                .count();
        return Map.of(
                "lookbackDays", report.lookbackDays(),
                "observedAccounts", report.observedAccounts(),
                "totalLockoutsLast30Days", report.totalLockoutsLast30Days(),
                "currentlyLockedAccounts", report.currentlyLockedAccounts(),
                "flaggedAccounts", report.flaggedAccounts(),
                "highRiskAccounts", highRisk,
                "signals", Map.of(
                        "failed15MinuteThreshold", triggered15Minute,
                        "failed24HourThreshold", triggered24Hour,
                        "failed7DayThreshold", triggered7Day
                )
        );
    }

    private static long value(Long count) {
        return count == null ? 0 : count;
    }

    private static List<String> readTextList(JsonNode node) {
        if (!node.isArray()) {
            return List.of();
        }
        List<String> values = new ArrayList<>();
        node.forEach(item -> {
            String value = item.asText("").trim();
            if (!value.isBlank() && values.size() < 4) {
                values.add(value);
            }
        });
        return List.copyOf(values);
    }

    private static UserAnomalyDetectionDTO withAnalysis(
            UserAnomalyDetectionDTO report,
            UserAnomalyDetectionDTO.AiAnalysis analysis
    ) {
        return new UserAnomalyDetectionDTO(
                report.analyzedAt(),
                report.lookbackDays(),
                report.observedAccounts(),
                report.totalLockoutsLast30Days(),
                report.currentlyLockedAccounts(),
                report.flaggedAccounts(),
                report.thresholds(),
                report.candidates(),
                analysis
        );
    }
}
