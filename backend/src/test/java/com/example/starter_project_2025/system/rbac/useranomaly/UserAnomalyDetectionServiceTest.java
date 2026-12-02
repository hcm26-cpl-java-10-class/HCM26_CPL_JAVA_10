package com.example.starter_project_2025.system.rbac.useranomaly;

import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityAggregate;
import com.example.starter_project_2025.system.auth.loginactivity.LoginActivityEventRepository;
import com.example.starter_project_2025.system.auth.loginactivity.LoginLockoutEventRepository;
import com.example.starter_project_2025.system.demo.aicourse.AiTextClient;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class UserAnomalyDetectionServiceTest {

    private LoginActivityEventRepository eventRepository;
    private LoginLockoutEventRepository lockoutEventRepository;
    private UserAnomalyAlertRepository alertRepository;
    private UserAnomalyReviewEventRepository reviewEventRepository;
    private UserRepository userRepository;
    private AiTextClient aiTextClient;
    private UserAnomalyDetectionService service;

    @BeforeEach
    void setUp() {
        eventRepository = mock(LoginActivityEventRepository.class);
        lockoutEventRepository = mock(LoginLockoutEventRepository.class);
        alertRepository = mock(UserAnomalyAlertRepository.class);
        reviewEventRepository = mock(UserAnomalyReviewEventRepository.class);
        userRepository = mock(UserRepository.class);
        aiTextClient = mock(AiTextClient.class);
        service = new UserAnomalyDetectionService(
                eventRepository,
                lockoutEventRepository,
                alertRepository,
                reviewEventRepository,
                userRepository,
                aiTextClient,
                new ObjectMapper()
        );
        ReflectionTestUtils.setField(service, "failureThreshold15Minutes", 5L);
        ReflectionTestUtils.setField(service, "failureThreshold24Hours", 10L);
        ReflectionTestUtils.setField(service, "failureThreshold7Days", 20L);
        ReflectionTestUtils.setField(service, "successAfterFailuresWindowMinutes", 30L);
        ReflectionTestUtils.setField(service, "failure15MinutesPoints", 5);
        ReflectionTestUtils.setField(service, "failure24HoursPoints", 3);
        ReflectionTestUtils.setField(service, "failure7DaysPoints", 3);
        ReflectionTestUtils.setField(service, "multipleThresholdsBonusPoints", 2);
        ReflectionTestUtils.setField(service, "mediumSeverityScore", 3);
        ReflectionTestUtils.setField(service, "highSeverityScore", 5);
        ReflectionTestUtils.setField(service, "successAfterFailuresPoints", 5);
        ReflectionTestUtils.setField(service, "adminPrivilegePoints", 3);
        ReflectionTestUtils.setField(service, "outsideHoursEnabled", false);
        ReflectionTestUtils.setField(service, "businessHoursStart", 8);
        ReflectionTestUtils.setField(service, "businessHoursEnd", 18);
        ReflectionTestUtils.setField(service, "businessHoursTimeZone", "Asia/Ho_Chi_Minh");
        when(lockoutEventRepository.countByUserSince(any())).thenReturn(List.of());
        when(lockoutEventRepository.countByLockedAtAfter(any())).thenReturn(0L);
    }

    @Test
    void flagsHighRiskUsersUsingFailedLoginThresholds() {
        Instant lastActivity = Instant.now();
        LoginActivityAggregate aggregate = new LoginActivityAggregate(
                7L, 5L, 10L, 20L, 1L, 30L, lastActivity
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        user.setFirstName("Test");
        user.setLastName("User");
        user.setLocked(true);
        user.setLockSource(User.LockSource.LOGIN_PROTECTION);
        user.setLockedUntil(lastActivity.plusSeconds(60));
        user.setFailedLoginLockoutCount(2);
        user.setFailedLoginLockoutTotal(5);
        user.setTemporaryLockedUntil(lastActivity.plusSeconds(60));
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of(aggregate));
        when(alertRepository.findAll()).thenReturn(List.of());
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(userRepository.countByLockedTrue()).thenReturn(1L);
        when(lockoutEventRepository.countByUserSince(any()))
                .thenReturn(List.<Object[]>of(new Object[]{7L, 3L}));
        when(lockoutEventRepository.countByLockedAtAfter(any())).thenReturn(3L);

        UserAnomalyDetectionDTO report = service.detect();

        assertEquals(1, report.observedAccounts());
        assertEquals(1, report.currentlyLockedAccounts());
        assertEquals(3, report.totalLockoutsLast30Days());
        assertEquals(1, report.flaggedAccounts());
        assertEquals("LOW", report.candidates().get(0).severity());
        assertTrue(report.candidates().get(0).accountLocked());
        assertEquals(3, report.candidates().get(0).loginLockoutCount());
        assertEquals(3, report.candidates().get(0).lockoutsLast30Days());
        var candidateJson = new ObjectMapper()
                .registerModule(new JavaTimeModule())
                .valueToTree(report.candidates().get(0));
        assertEquals(5, candidateJson.path("failuresLast15Minutes").asLong());
        assertEquals(10, candidateJson.path("failuresLast24Hours").asLong());
        assertEquals(20, candidateJson.path("failuresLast7Days").asLong());
        assertEquals("TEMPORARY", report.candidates().get(0).accountLockStatus());
        assertEquals(1, report.candidates().get(0).signals().size());
        assertEquals(
                "Failure-threshold points were suppressed because the account is locked.",
                report.candidates().get(0).signals().get(0)
        );
        assertEquals(5, report.thresholds().failures15Minutes());
        verify(alertRepository).save(any(UserAnomalyAlert.class));
        verifyNoInteractions(aiTextClient);
    }

    @Test
    void retainsPreviouslyFlaggedAccountsAfterCurrentThresholdsExpire() {
        Instant lastActivity = Instant.now().minusSeconds(8 * 24 * 60 * 60L);
        UserAnomalyAlert alert = new UserAnomalyAlert(
                7L,
                "HIGH",
                5L,
                10L,
                20L,
                0L,
                30L,
                5L,
                10L,
                20L,
                lastActivity
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of());
        when(alertRepository.findAll()).thenReturn(List.of(alert));
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(List.of(7L)))
                .thenReturn(List.of());

        UserAnomalyDetectionDTO report = service.detect();

        assertEquals(0, report.observedAccounts());
        assertEquals(1, report.flaggedAccounts());
        assertEquals(1, report.candidates().size());
        assertFalse(report.candidates().get(0).reviewed());
        assertEquals(lastActivity, report.candidates().get(0).lastActivityAt());
        assertEquals(5, report.candidates().get(0).peakFailed15Minutes());
        assertEquals(10, report.candidates().get(0).peakFailed24Hours());
        assertEquals(20, report.candidates().get(0).peakFailed7Days());
        assertEquals(0, report.candidates().get(0).currentFailuresLast15Minutes());
        assertEquals("HIGH", report.candidates().get(0).severity());
        assertEquals("15_MINUTES", report.candidates().get(0).triggeredRule());
        assertNotNull(report.candidates().get(0).triggeredAt());
        assertEquals("Exceeded 15-minute threshold (5/5).", report.candidates().get(0).signals().get(0));
        verify(alertRepository).save(alert);
    }

    @Test
    void keepsPreviouslyFlaggedAccountInReviewedListAfterThresholdsExpire() {
        Instant lastActivity = Instant.now().minusSeconds(8 * 24 * 60 * 60L);
        UserAnomalyAlert alert = new UserAnomalyAlert(
                7L,
                "HIGH",
                5L,
                10L,
                20L,
                0L,
                30L,
                5L,
                10L,
                20L,
                lastActivity
        );
        UserAnomalyReviewEvent review = new UserAnomalyReviewEvent(
                7L,
                3L,
                "admin@example.com",
                Instant.now(),
                lastActivity,
                null,
                null
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of());
        when(alertRepository.findAll()).thenReturn(List.of(alert));
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(List.of(7L)))
                .thenReturn(List.of(review));

        UserAnomalyDetectionDTO report = service.detect();

        assertEquals(1, report.flaggedAccounts());
        assertTrue(report.candidates().get(0).reviewed());
        assertEquals("HIGH", report.candidates().get(0).severity());
        assertEquals("admin@example.com", report.candidates().get(0).reviewedBy());
    }

    @Test
    void identifiesAdminLocksWithoutCountingThemAsLoginProtectionLockouts() {
        Instant lastActivity = Instant.now().minusSeconds(8 * 24 * 60 * 60L);
        UserAnomalyAlert alert = new UserAnomalyAlert(
                7L, "MEDIUM", 0L, 10L, 20L, 0L, 30L, 5L, 10L, 20L, lastActivity
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        user.setLocked(true);
        user.setLockSource(User.LockSource.ADMIN);
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of());
        when(alertRepository.findAll()).thenReturn(List.of(alert));
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(List.of(7L)))
                .thenReturn(List.of());

        UserAnomalyDetectionDTO.Candidate candidate = service.detect().candidates().get(0);

        assertTrue(candidate.accountLocked());
        assertEquals("ADMIN", candidate.accountLockStatus());
        assertEquals(0, candidate.lockoutsLast30Days());
    }

    @Test
    void movesReviewedAlertBackToReviewWhenNewThresholdActivityIsDetected() {
        Instant previousActivity = Instant.now().minusSeconds(60);
        Instant newActivity = Instant.now();
        UserAnomalyAlert alert = new UserAnomalyAlert(
                7L,
                "HIGH",
                5L,
                10L,
                20L,
                0L,
                30L,
                5L,
                10L,
                20L,
                previousActivity
        );
        UserAnomalyReviewEvent review = new UserAnomalyReviewEvent(
                7L,
                3L,
                "admin@example.com",
                previousActivity,
                previousActivity,
                null,
                null
        );
        LoginActivityAggregate aggregate = new LoginActivityAggregate(
                7L, 5L, 10L, 20L, 1L, 31L, newActivity
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of(aggregate));
        when(alertRepository.findAll()).thenReturn(List.of(alert));
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(List.of(7L)))
                .thenReturn(List.of(review));

        UserAnomalyDetectionDTO report = service.detect();

        assertEquals(1, report.flaggedAccounts());
        assertFalse(report.candidates().get(0).reviewed());
        assertEquals(newActivity, report.candidates().get(0).lastActivityAt());
    }

    @Test
    void preservesMaximumAlertCountsWhenCurrentCountsFallBelowThresholds() {
        Instant lastActivity = Instant.now();
        UserAnomalyAlert alert = new UserAnomalyAlert(
                7L,
                "HIGH",
                5L,
                10L,
                20L,
                0L,
                30L,
                5L,
                10L,
                20L,
                lastActivity.minusSeconds(60)
        );
        LoginActivityAggregate aggregate = new LoginActivityAggregate(
                7L, 0L, 5L, 5L, 1L, 31L, lastActivity
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of(aggregate));
        when(alertRepository.findAll()).thenReturn(List.of(alert));
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(List.of(7L)))
                .thenReturn(List.of());

        UserAnomalyDetectionDTO report = service.detect();

        UserAnomalyDetectionDTO.Candidate candidate = report.candidates().get(0);
        assertEquals(5, candidate.peakFailed15Minutes());
        assertEquals(10, candidate.peakFailed24Hours());
        assertEquals(20, candidate.peakFailed7Days());
        assertEquals(0, candidate.currentFailuresLast15Minutes());
        assertEquals(5, candidate.currentFailuresLast24Hours());
        assertEquals(5, candidate.currentFailuresLast7Days());
        assertEquals("HIGH", candidate.severity());
        assertEquals("15_MINUTES", candidate.triggeredRule());
        assertEquals("Exceeded 15-minute threshold (5/5).", candidate.signals().get(0));
        verify(alertRepository).save(alert);
    }

    @Test
    void marksAlertMediumWhenOnlyLongerWindowThresholdIsMet() {
        Instant lastActivity = Instant.now();
        LoginActivityAggregate aggregate = new LoginActivityAggregate(
                7L, 0L, 10L, 10L, 0L, 31L, lastActivity
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of(aggregate));
        when(alertRepository.findAll()).thenReturn(List.of());
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(List.of(7L)))
                .thenReturn(List.of());

        UserAnomalyDetectionDTO report = service.detect();

        assertEquals("MEDIUM", report.candidates().get(0).severity());
        assertEquals(List.of("Exceeded 24-hour threshold (10/10, +3 points)."),
                report.candidates().get(0).signals());
        assertEquals("24_HOURS", report.candidates().get(0).triggeredRule());
    }

    @Test
    void notifiesAgainWhenANewAlertEscalatesToHigherPeakSeverity() {
        Instant previousActivity = Instant.now().minusSeconds(60);
        Instant newActivity = Instant.now();
        UserAnomalyAlert alert = new UserAnomalyAlert(
                7L, "MEDIUM", 0L, 10L, 20L, 0L, 30L, 5L, 10L, 20L, previousActivity
        );
        LoginActivityAggregate aggregate = new LoginActivityAggregate(
                7L, 5L, 10L, 20L, 0L, 31L, newActivity
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        user.setFirstName("Test");
        user.setLastName("User");
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of(aggregate));
        when(alertRepository.findAll()).thenReturn(List.of(alert));
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(reviewEventRepository.findByUserIdInOrderByReviewedAtDesc(List.of(7L)))
                .thenReturn(List.of());

        UserAnomalyDetectionDTO report = service.detect();

        assertEquals("HIGH", report.candidates().get(0).severity());
    }

    @Test
    void reviewRecordsReviewerAndActivityCutoff() {
        Instant lastActivity = Instant.now();
        when(alertRepository.findFirstByUserId(7L)).thenReturn(java.util.Optional.of(new UserAnomalyAlert(
                7L, "MEDIUM", 0L, 10L, 20L, 0L, 30L, 5L, 10L, 20L, lastActivity
        )));
        when(eventRepository.findFirstByUserIdOrderByOccurredAtDesc(7L))
                .thenReturn(java.util.Optional.of(new com.example.starter_project_2025.system.auth.loginactivity.LoginActivityEvent(
                        7L,
                        com.example.starter_project_2025.system.auth.loginactivity.LoginActivityOutcome.FAILURE,
                        lastActivity
                )));
        when(reviewEventRepository.save(any(UserAnomalyReviewEvent.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        UserAnomalyReviewDTO review = service.markReviewed(
                7L, 3L, "admin@example.com",
                new UserAnomalyReviewRequest(UserAnomalyReviewOutcome.REAL_THREAT, null));

        assertEquals(7L, review.userId());
        assertEquals("admin@example.com", review.reviewedBy());
        assertEquals(lastActivity, review.reviewedThrough());
        assertNotNull(review.reviewedAt());
    }

    @Test
    void canReviewPersistedAlertAfterLoginEventsArePurged() {
        Instant lastActivity = Instant.now().minusSeconds(40L * 24 * 60 * 60);
        UserAnomalyAlert alert = new UserAnomalyAlert(
                7L,
                "MEDIUM",
                0L,
                10L,
                20L,
                0L,
                30L,
                5L,
                10L,
                20L,
                lastActivity
        );
        when(eventRepository.findFirstByUserIdOrderByOccurredAtDesc(7L))
                .thenReturn(java.util.Optional.empty());
        when(alertRepository.findFirstByUserId(7L)).thenReturn(java.util.Optional.of(alert));
        when(reviewEventRepository.save(any(UserAnomalyReviewEvent.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        UserAnomalyReviewDTO review = service.markReviewed(
                7L, 3L, "admin@example.com",
                new UserAnomalyReviewRequest(UserAnomalyReviewOutcome.REAL_THREAT, null));

        assertEquals(lastActivity, review.reviewedThrough());
        assertEquals("admin@example.com", review.reviewedBy());
    }

    @Test
    void aiReceivesOnlyAggregateCountsWithoutAccountIdentifiers() throws Exception {
        LoginActivityAggregate aggregate = new LoginActivityAggregate(
                7L, 5L, 10L, 20L, 1L, 30L, Instant.now()
        );
        User user = new User();
        user.setId(7L);
        user.setEmail("private@example.com");
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any()))
                .thenReturn(List.of(aggregate));
        when(userRepository.findAllById(List.of(7L))).thenReturn(List.of(user));
        when(aiTextClient.generateJson(anyString(), anyList(), anyDouble()))
                .thenReturn(new ObjectMapper().readTree("""
                        {"summary":"Review repeated failures","highlights":[],"recommendations":[]}
                        """));

        UserAnomalyDetectionDTO report = service.analyze();

        assertNotNull(report.aiAnalysis());
        assertFalse(report.aiAnalysis().summary().isBlank());
        verify(aiTextClient).generateJson(anyString(), argThat(turns ->
                turns.stream().noneMatch(turn -> turn.text().contains("private@example.com"))
        ), anyDouble());
    }

    @Test
    void escalatesLockoutDuration15MinutesThen1HourThen5DaysThenAdminUnlock() {
        User user = new User();
        user.setId(7L);
        user.setEmail("user@example.com");
        user.setLocked(false);
        user.setFailedLoginLockoutLevel(0);
        when(eventRepository.aggregateSince(any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        when(alertRepository.findAll()).thenReturn(List.of());
        when(userRepository.findByIdForLoginLockout(7L)).thenReturn(java.util.Optional.of(user));
        when(userRepository.findAdminUserIds(List.of(7L))).thenReturn(List.of());

        UserAnomalyDetectionService.LockoutResult first = service.lockAfterRepeatedFailures(7L);
        assertTrue(first.locked());
        assertEquals(1, first.escalationLevel());
        assertEquals(15L, java.time.Duration.between(first.lockedAt(), first.lockedUntil()).toMinutes());

        user.setLocked(false);
        user.setLockedUntil(null);
        UserAnomalyDetectionService.LockoutResult second = service.lockAfterRepeatedFailures(7L);
        assertTrue(second.locked());
        assertEquals(2, second.escalationLevel());
        assertEquals(60L, java.time.Duration.between(second.lockedAt(), second.lockedUntil()).toMinutes());

        user.setLocked(false);
        user.setLockedUntil(null);
        UserAnomalyDetectionService.LockoutResult third = service.lockAfterRepeatedFailures(7L);
        assertTrue(third.locked());
        assertEquals(3, third.escalationLevel());
        assertEquals(5L, java.time.Duration.between(third.lockedAt(), third.lockedUntil()).toDays());

        user.setLocked(false);
        user.setLockedUntil(null);
        UserAnomalyDetectionService.LockoutResult fourth = service.lockAfterRepeatedFailures(7L);
        assertTrue(fourth.locked());
        assertEquals(4, fourth.escalationLevel());
        assertNull(fourth.lockedUntil());
        assertNotNull(user.getLoginFailureResetAt());
    }
}
