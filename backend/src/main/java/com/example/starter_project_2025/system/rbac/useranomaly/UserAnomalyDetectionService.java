package com.example.starter_project_2025.system.rbac.useranomaly;

import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityAggregate;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityEventRepository;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityOutcome;
import com.example.starter_project_2025.system.auth.loginactivity.LoginLockoutEvent;
import com.example.starter_project_2025.system.auth.loginactivity.LoginLockoutEventRepository;
import com.example.starter_project_2025.system.demo.aicourse.AiTextClient;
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
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserAnomalyDetectionService {

    public record LockoutResult(
            boolean locked,
            int escalationLevel,
            Instant lockedAt,
            Instant lockedUntil
    ) {
    }

    private static final String SYSTEM_INSTRUCTION = """
            You summarize and explain aggregate login security metrics for an education platform.
            Use only the supplied counts. Do not infer identity, location, intent, or causes.
            Do not decide which accounts should be flagged and do not recommend automatic account locking.
            Write concise, neutral English.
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
    private final AiTextClient aiTextClient;
    private final ObjectMapper objectMapper;

    @Value("${app.security.user-anomaly.failure-threshold-15m:5}")
    private long failureThreshold15Minutes;

    @Value("${app.security.user-anomaly.failure-threshold-24h:10}")
    private long failureThreshold24Hours;

    @Value("${app.security.user-anomaly.failure-threshold-7d:20}")
    private long failureThreshold7Days;

    @Value("${app.security.user-anomaly.success-after-failures-window-minutes:30}")
    private long successAfterFailuresWindowMinutes;

    @Value("${app.security.user-anomaly.risk-points.failure-15m:5}")
    private int failure15MinutesPoints;

    @Value("${app.security.user-anomaly.risk-points.failure-24h:3}")
    private int failure24HoursPoints;

    @Value("${app.security.user-anomaly.risk-points.failure-7d:3}")
    private int failure7DaysPoints;

    @Value("${app.security.user-anomaly.risk-points.multiple-thresholds:2}")
    private int multipleThresholdsBonusPoints;

    @Value("${app.security.user-anomaly.risk-points.success-after-failures:5}")
    private int successAfterFailuresPoints;

    @Value("${app.security.user-anomaly.risk-points.admin-privilege:3}")
    private int adminPrivilegePoints;

    @Value("${app.security.user-anomaly.risk-points.outside-hours:1}")
    private int outsideHoursPoints;

    @Value("${app.security.user-anomaly.severity.medium-score:3}")
    private int mediumSeverityScore;

    @Value("${app.security.user-anomaly.severity.high-score:5}")
    private int highSeverityScore;

    @Value("${app.security.user-anomaly.outside-hours.enabled:true}")
    private boolean outsideHoursEnabled;

    @Value("${app.security.user-anomaly.outside-hours.start:8}")
    private int businessHoursStart;

    @Value("${app.security.user-anomaly.outside-hours.end:18}")
    private int businessHoursEnd;

    @Value("${app.security.user-anomaly.outside-hours.time-zone:Asia/Ho_Chi_Minh}")
    private String businessHoursTimeZone;

    @Transactional
    public UserAnomalyDetectionDTO detect() {
        return detectAt(Instant.now());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public LockoutResult lockAfterRepeatedFailures(Long userId) {
        Instant now = Instant.now();
        detectAt(now);

        User user = userRepository.findByIdForLoginLockout(userId).orElse(null);
        boolean expiredTemporaryLock = user != null
                && Boolean.TRUE.equals(user.getLocked())
                && user.getLockedUntil() != null
                && !user.getLockedUntil().isAfter(now);
        if (user == null || (Boolean.TRUE.equals(user.getLocked()) && !expiredTemporaryLock)) {
            return new LockoutResult(false, 0, null, null);
        }
        if (userRepository.findAdminUserIds(List.of(userId)).contains(userId)) {
            return new LockoutResult(false, 0, null, null);
        }

        int escalationLevel = Math.min(user.getFailedLoginLockoutLevel() + 1, 4);
        Instant lockedAt = Instant.now();
        Instant lockedUntil = switch (escalationLevel) {
            case 1 -> lockedAt.plus(Duration.ofMinutes(15));
            case 2 -> lockedAt.plus(Duration.ofHours(1));
            case 3 -> lockedAt.plus(Duration.ofDays(5));
            default -> null;
        };
        user.setFailedLoginLockoutLevel(escalationLevel);
        user.setLockedUntil(lockedUntil);
        user.setLocked(true);
        user.setLockSource(User.LockSource.LOGIN_PROTECTION);
        user.setLockReason(UserLockReason.LOGIN_PROTECTION);
        user.setLoginFailureResetAt(lockedAt);
        userRepository.save(user);
        lockoutEventRepository.save(new LoginLockoutEvent(userId, lockedAt));
        return new LockoutResult(true, escalationLevel, lockedAt, lockedUntil);
    }

    public LockedAccountPageDTO getLockedAccounts(int page, int size) {
        return getLockedAccounts(page, size, false, null);
    }

    public LockedAccountPageDTO getLockedAccounts(
            int page,
            int size,
            boolean requiresAdminUnlock,
            String search
    ) {
        return getLockedAccounts(page, size, requiresAdminUnlock, false, search);
    }

    public LockedAccountPageDTO getLockedAccounts(
            int page,
            int size,
            boolean requiresAdminUnlock,
            boolean loginProtectionRequiresAdminUnlock,
            String search
    ) {
        if (page < 0 || size < 1 || size > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid page or page size");
        }

        String normalizedSearch = search == null || search.isBlank() ? null : search.strip();
        Page<User> lockedUsers = userRepository.searchLockedAccounts(
                Instant.now(),
                requiresAdminUnlock,
                loginProtectionRequiresAdminUnlock,
                User.LockSource.LOGIN_PROTECTION,
                normalizedSearch,
                PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "email"))
        );
        return new LockedAccountPageDTO(
                lockedUsers.getContent().stream()
                        .map(user -> new LockedAccountPageDTO.LockedAccount(
                                user.getId(),
                                user.getEmail(),
                                user.getFirstName() == null
                                        ? ""
                                        : user.getFirstName() + (user.getLastName() == null ? "" : " " + user.getLastName()),
                                lockStatus(user),
                                user.getLockedUntil(),
                                user.getLockedUntil() == null
                        ))
                        .toList(),
                lockedUsers.getNumber(),
                lockedUsers.getSize(),
                lockedUsers.getTotalElements(),
                lockedUsers.getTotalPages()
        );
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
    public UserAnomalyReviewDTO markReviewed(
            Long userId,
            Long reviewerId,
            String reviewerEmail,
            UserAnomalyReviewRequest reviewRequest
    ) {
        UserAnomalyAlert alert = alertRepository.findFirstByUserId(userId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "No anomaly alert was found for this account."
                ));
        Instant reviewedThrough = eventRepository.findFirstByUserIdOrderByOccurredAtDesc(userId)
                .map(event -> event.getOccurredAt())
                .orElseGet(alert::getLastActivityAt);
        String note = reviewRequest.note() == null || reviewRequest.note().isBlank()
                ? null
                : reviewRequest.note().strip();
        Instant reviewedAt = Instant.now();
        UserAnomalyReviewEvent review = reviewEventRepository.save(new UserAnomalyReviewEvent(
                userId,
                reviewerId,
                reviewerEmail,
                reviewedAt,
                reviewedThrough,
                reviewRequest.outcome().name(),
                note
        ));
        alert.recordReview(reviewRequest.outcome().name(), note);
        alertRepository.save(alert);
        return new UserAnomalyReviewDTO(
                review.getUserId(),
                review.getReviewedAt(),
                review.getReviewedThrough(),
                review.getReviewedByEmail(),
                reviewRequest.outcome(),
                note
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
        UserAnomalyRiskPolicy riskPolicy = riskPolicy();
        List<LoginActivityAggregate> aggregates = eventRepository.aggregateSince(
                LoginActivityOutcome.FAILURE,
                LoginActivityOutcome.SUCCESS,
                now.minus(Duration.ofMinutes(15)),
                now.minus(Duration.ofHours(24)),
                now.minus(Duration.ofDays(7)),
                now.minus(Duration.ofDays(LOOKBACK_DAYS))
        );
        Duration successWindow = riskPolicy.settings().successAfterFailuresWindow();
        Map<Long, UserAnomalyRiskPolicy.SuccessAfterFailures> recentSuccessesAfterFailures =
                riskPolicy.findRecentSuccessesAfterFailures(
                        eventRepository.findByOccurredAtGreaterThanEqualOrderByOccurredAtAscIdAsc(
                                now.minus(successWindow.multipliedBy(2))),
                        now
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
        java.util.Set<Long> adminUserIds = userIds.isEmpty()
                ? java.util.Set.of()
                : java.util.Set.copyOf(userRepository.findAdminUserIds(userIds));
        Map<Long, UserAnomalyReviewEvent> latestReviews = new HashMap<>();
        if (!userIds.isEmpty()) {
            reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(userIds)
                    .forEach(review -> latestReviews.putIfAbsent(review.getUserId(), review));
        }

        java.util.Set<Long> aggregatedUserIds = new java.util.HashSet<>();
        Map<Long, UserAnomalyRiskPolicy.FailureCounts> currentFailuresByUser = new HashMap<>();
        for (LoginActivityAggregate aggregate : aggregates) {
            aggregatedUserIds.add(aggregate.userId());
            long failures15Minutes = value(aggregate.failuresLast15Minutes());
            long failures24Hours = value(aggregate.failuresLast24Hours());
            long failures7Days = value(aggregate.failuresLast7Days());
            currentFailuresByUser.put(
                    aggregate.userId(),
                    new UserAnomalyRiskPolicy.FailureCounts(
                            failures15Minutes, failures24Hours, failures7Days)
            );
            User user = usersById.get(aggregate.userId());
            if (user == null) {
                continue;
            }
            UserAnomalyRiskPolicy.SuccessAfterFailures successAfterFailures =
                    recentSuccessesAfterFailures.get(aggregate.userId());
            UserAnomalyRiskPolicy.Evaluation evaluation = riskPolicy.evaluate(
                    new UserAnomalyRiskPolicy.FailureCounts(
                            failures15Minutes, failures24Hours, failures7Days),
                    successAfterFailures == null ? 0 : successAfterFailures.failedAttempts(),
                    adminUserIds.contains(aggregate.userId()),
                    Boolean.TRUE.equals(user.getLocked()),
                    aggregate.lastActivityAt()
            );
            Instant triggeredAt = successAfterFailures == null
                    ? aggregate.lastActivityAt()
                    : successAfterFailures.successfulAt();

            UserAnomalyAlert alert = alertsByUser.get(aggregate.userId());
            if (alert == null && !evaluation.triggered()) {
                continue;
            }
            if (alert == null) {
                alert = new UserAnomalyAlert(
                        aggregate.userId(),
                        evaluation.severity(),
                        failures15Minutes,
                        failures24Hours,
                        failures7Days,
                        value(aggregate.successesLast24Hours()),
                        value(aggregate.eventsLast30Days()),
                        failureThreshold15Minutes,
                        failureThreshold24Hours,
                        failureThreshold7Days,
                        triggeredAt
                );
                alert.recordPeak(
                        failures15Minutes,
                        failures24Hours,
                        failures7Days,
                        evaluation.severity(),
                        evaluation.triggeredRule(),
                        evaluation.riskScore(),
                        String.join("\n", evaluation.signals()),
                        triggeredAt
                );
            } else {
                alert.initializePeakFromExisting();
                UserAnomalyReviewEvent review = latestReviews.get(aggregate.userId());
                boolean alertIsNew = review == null
                        || review.getReviewedThrough().isBefore(aggregate.lastActivityAt());
                if (alertIsNew && evaluation.triggered()) {
                    alert.recordPeak(
                            failures15Minutes,
                            failures24Hours,
                            failures7Days,
                            evaluation.severity(),
                            evaluation.triggeredRule(),
                            evaluation.riskScore(),
                            String.join("\n", evaluation.signals()),
                            aggregate.lastActivityAt()
                    );
                }
                alert.updateSnapshot(
                        aggregate.userId(),
                        evaluation.severity(),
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
                        lockoutsByUser.getOrDefault(alert.getUserId(), 0L),
                        currentFailuresByUser.getOrDefault(
                                alert.getUserId(), new UserAnomalyRiskPolicy.FailureCounts(0, 0, 0))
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
                userRepository.countByLockedTrue(),
                candidates.size(),
                thresholds(),
                riskScoring(),
                reviewStats(now),
                candidates,
                null
        );
    }

    private UserAnomalyDetectionDTO.Candidate toCandidate(
            UserAnomalyAlert alert,
            User user,
            UserAnomalyReviewEvent review,
            long lockoutsLast30Days,
            UserAnomalyRiskPolicy.FailureCounts currentFailures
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
        List<String> signals = alert.effectiveRiskSignals();
        if (signals.isEmpty()) {
            signals = List.of(triggeredRule == null
                    ? "Trigger details are unavailable for this legacy alert."
                    : triggeredSignal(alert, triggeredRule, peak15Minutes, peak24Hours, peak7Days));
        }
        String lockStatus = lockStatus(user);

        return new UserAnomalyDetectionDTO.Candidate(
                user.getId(),
                user.getEmail(),
                fullName,
                alert.effectivePeakSeverity(),
                alert.getRiskScore(),
                !"UNLOCKED".equals(lockStatus),
                lockStatus,
                (int) Math.min(Integer.MAX_VALUE, lockoutsLast30Days),
                lockoutsLast30Days,
                false,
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
                review == null ? alert.getReviewOutcome() : review.getReviewOutcome(),
                review == null ? alert.getReviewNote() : review.getReviewNote(),
                signals,
                alert.getId()
        );
    }

    private String lockStatus(User user) {
        if (!Boolean.TRUE.equals(user.getLocked())) {
            return "UNLOCKED";
        }
        User.LockSource source = user.getLockSource();
        if (source == User.LockSource.ADMIN) {
            return "ADMIN";
        }
        if (source == User.LockSource.LOGIN_PROTECTION
                || (source == null && user.getLockedUntil() != null)) {
            return user.getLockedUntil() == null ? "LOGIN_PROTECTION" : "TEMPORARY";
        }
        return "LOCKED_UNKNOWN";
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
            case "SUCCESS_AFTER_FAILURES" -> "Successful login after failed attempts; sequence details are unavailable for this legacy alert.";
            default -> "Trigger details are unavailable for this legacy alert.";
        };
    }

    private UserAnomalyDetectionDTO.Thresholds thresholds() {
        return new UserAnomalyDetectionDTO.Thresholds(
                failureThreshold15Minutes,
                failureThreshold24Hours,
                failureThreshold7Days,
                successAfterFailuresWindowMinutes
        );
    }

    private UserAnomalyDetectionDTO.RiskScoring riskScoring() {
        return new UserAnomalyDetectionDTO.RiskScoring(
                failure15MinutesPoints,
                failure24HoursPoints,
                failure7DaysPoints,
                multipleThresholdsBonusPoints,
                successAfterFailuresPoints,
                adminPrivilegePoints,
                outsideHoursPoints,
                mediumSeverityScore,
                highSeverityScore,
                outsideHoursEnabled,
                businessHoursStart,
                businessHoursEnd,
                businessHoursTimeZone
        );
    }

    private UserAnomalyDetectionDTO.ReviewStats reviewStats(Instant now) {
        long realThreats = 0;
        long falseAlarms = 0;
        for (Object[] row : reviewEventRepository.countByOutcomeSince(now.minus(Duration.ofDays(30)))) {
            String outcome = (String) row[0];
            long count = ((Number) row[1]).longValue();
            if (UserAnomalyReviewOutcome.REAL_THREAT.name().equals(outcome)) {
                realThreats = count;
            } else if (UserAnomalyReviewOutcome.FALSE_ALARM.name().equals(outcome)) {
                falseAlarms = count;
            }
        }
        return new UserAnomalyDetectionDTO.ReviewStats(realThreats, falseAlarms);
    }

    private UserAnomalyRiskPolicy riskPolicy() {
        return new UserAnomalyRiskPolicy(new UserAnomalyRiskPolicy.Settings(
                failureThreshold15Minutes,
                failureThreshold24Hours,
                failureThreshold7Days,
                Duration.ofMinutes(successAfterFailuresWindowMinutes),
                failure15MinutesPoints,
                failure24HoursPoints,
                failure7DaysPoints,
                multipleThresholdsBonusPoints,
                successAfterFailuresPoints,
                adminPrivilegePoints,
                outsideHoursPoints,
                mediumSeverityScore,
                highSeverityScore,
                outsideHoursEnabled,
                businessHoursStart,
                businessHoursEnd,
                ZoneId.of(businessHoursTimeZone)
        ));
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
        long successfulAfterFailures = report.candidates().stream()
                .filter(candidate -> "SUCCESS_AFTER_FAILURES".equals(candidate.triggeredRule()))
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
                        "failed7DayThreshold", triggered7Day,
                        "successfulAfterFailures", successfulAfterFailures
                ),
                "reviewOutcomesLast30Days", Map.of(
                        "realThreat", report.reviewStats().realThreatLast30Days(),
                        "falseAlarm", report.reviewStats().falseAlarmLast30Days()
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
                report.riskScoring(),
                report.reviewStats(),
                report.candidates(),
                analysis
        );
    }
}
