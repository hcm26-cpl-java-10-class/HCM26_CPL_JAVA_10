package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.system.demo.aicourse.AiTextClient;
import com.example.starter_project_2025.system.demo.certificate.ai.CertificateForecastAiService;
import com.example.starter_project_2025.system.demo.certificate.forecast.CertificateForecastController;
import com.example.starter_project_2025.system.demo.certificate.forecast.CertificateForecastDTO.*;
import com.example.starter_project_2025.system.demo.certificate.forecast.CertificateForecastService;
import com.example.starter_project_2025.system.demo.certificate.forecast.CertificatePredictionHistory;
import com.example.starter_project_2025.system.demo.certificate.forecast.CertificatePredictionHistoryRepository;
import com.example.starter_project_2025.system.demo.certificate.prediction.BaselineCertificatePredictionEngine;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionRiskLevel;
import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.demo.course.CourseAssessmentService;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollment;
import com.example.starter_project_2025.system.demo.report.CourseReportRepository;
import com.example.starter_project_2025.system.demo.student_score.StudentScoreRepository;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CertificateForecastServiceTest {

    private CertificatePredictionHistoryRepository historyRepository;
    private CertificateRepository certificateRepository;
    private CourseReportRepository courseReportRepository;
    private CourseAssessmentService courseAssessmentService;
    private StudentScoreRepository studentScoreRepository;
    private AiTextClient aiTextClient;
    private NotificationService notificationService;
    private CertificateForecastService service;

    private Course course1;
    private User user1;
    private User user2;
    private CourseEnrollment enrollment1;
    private CourseEnrollment enrollment2;

    @BeforeEach
    void setUp() {
        historyRepository = mock(CertificatePredictionHistoryRepository.class);
        certificateRepository = mock(CertificateRepository.class);
        courseReportRepository = mock(CourseReportRepository.class);
        courseAssessmentService = mock(CourseAssessmentService.class);
        studentScoreRepository = mock(StudentScoreRepository.class);
        aiTextClient = mock(AiTextClient.class);
        notificationService = mock(NotificationService.class);

        BaselineCertificatePredictionEngine engine = new BaselineCertificatePredictionEngine();
        CertificateForecastAiService aiService = new CertificateForecastAiService(aiTextClient);
        service = new CertificateForecastService(
                historyRepository,
                certificateRepository,
                courseReportRepository,
                courseAssessmentService,
                studentScoreRepository,
                engine,
                aiService,
                notificationService,
                new ObjectMapper()
        );

        setAdminAuth();

        course1 = Course.builder().id(1L).name("Java Backend Mastery").build();
        user1 = User.builder().id(10L).firstName("An").lastName("Nguyen").email("an@test.com").isActive(true).build();
        user2 = User.builder().id(11L).firstName("Binh").lastName("Tran").email("binh@test.com").isActive(true).build();

        enrollment1 = CourseEnrollment.builder()
                .id(100L).user(user1).course(course1)
                .createdAt(LocalDateTime.now().minusDays(15))
                .lastAccessedAt(LocalDateTime.now().minusDays(1))
                .isActive(true)
                .build();
        enrollment2 = CourseEnrollment.builder()
                .id(101L).user(user2).course(course1)
                .createdAt(LocalDateTime.now().minusDays(40))
                .lastAccessedAt(LocalDateTime.now().minusDays(22))
                .isActive(true)
                .build();

        when(studentScoreRepository.findByStudentEmailIgnoreCaseAndStatusIn(anyString(), anyCollection()))
                .thenReturn(List.of());
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void setAdminAuth() {
        var auth = new UsernamePasswordAuthenticationToken(
                "admin@test.com", "N/A",
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"), new SimpleGrantedAuthority("CERTIFICATE_READ"))
        );
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    private void mockStandardData() {
        when(courseReportRepository.findAllCoursesWithMeta()).thenReturn(List.of(course1));
        when(historyRepository.findActiveEnrollmentsForCourses(anyCollection())).thenReturn(List.of(enrollment1, enrollment2));
        when(certificateRepository.findUserCoursePairsByCourseIds(anyCollection())).thenReturn(List.of());
        when(historyRepository.findActiveLessonStatsByCourseIds(anyCollection()))
                .thenReturn(List.<Object[]>of(new Object[]{1L, 10L, 180L}));

        LocalDateTime yesterday = LocalDateTime.now().minusDays(1);
        LocalDateTime longAgo = LocalDateTime.now().minusDays(22);
        List<Object[]> progressRows = new java.util.ArrayList<>();
        for (int i = 0; i < 8; i++) {
            progressRows.add(new Object[]{100L, true, yesterday.minusDays(i % 5), yesterday, 1800L});
        }
        progressRows.add(new Object[]{101L, true, longAgo, longAgo, 600L});
        when(historyRepository.findActiveLessonProgressByEnrollmentIds(anyCollection())).thenReturn(progressRows);

        when(courseAssessmentService.plan(1L)).thenReturn(new CourseAssessmentService.Plan(BigDecimal.valueOf(100), true, List.of()));
        when(courseAssessmentService.grade(1L, 10L)).thenReturn(new CourseAssessmentService.Grade(BigDecimal.valueOf(8.5), "PASSED", List.of()));
        when(courseAssessmentService.grade(1L, 11L)).thenReturn(new CourseAssessmentService.Grade(BigDecimal.valueOf(3.0), "FAILED", List.of()));
        when(certificateRepository.countIssuedByDateAndCourseIds(anyCollection(), any(), any()))
                .thenReturn(List.<Object[]>of(new Object[]{LocalDate.now().minusDays(2), 3L}));
    }

    @Test
    void overviewShouldSeparateActualAndPredictedAndRespectHorizon() {
        mockStandardData();

        ForecastOverviewResponse response = service.getOverview(null, 14);

        assertEquals(14, response.horizonDays());
        assertEquals(2L, response.activeEnrollments());
        assertEquals(1L, response.highRiskLearners());
        assertEquals(1L, response.lowRiskLearners());
        assertTrue(response.expectedCertificates() >= 1L);
        assertTrue(response.sufficientData());
        assertNotNull(response.averageCompletionProbability());
        assertTrue(response.issuanceSeries().stream().anyMatch(p -> "ACTUAL".equals(p.dataType()) && p.actualIssued() != null));
        assertTrue(response.issuanceSeries().stream().anyMatch(p -> "PREDICTED".equals(p.dataType()) && p.predictedIssued() != null));
        // Never issues certificates during forecast
        verify(certificateRepository, never()).save(any());
    }

    @Test
    void learnerListShouldFilterBySearchAndRiskLevel() {
        mockStandardData();

        LearnerPredictionPageResponse highOnly = service.getLearnerPredictions(
                null, "Binh", PredictionRiskLevel.HIGH, "risk", "desc", 0, 10
        );

        assertEquals(1, highOnly.items().size());
        assertEquals("Binh Tran", highOnly.items().get(0).studentName());
        assertEquals(PredictionRiskLevel.HIGH, highOnly.items().get(0).riskLevel());
    }

    @Test
    void aiInsightShouldFallbackGracefullyWhenAiUnavailable() {
        mockStandardData();
        when(historyRepository.findEnrollmentWithMeta(101L)).thenReturn(Optional.of(enrollment2));
        when(aiTextClient.isConfigured()).thenReturn(false);

        AiInsightResponse insight = service.getAiInsight(101L);

        assertFalse(insight.generatedByAi());
        assertEquals("FALLBACK_RULE_BASED", insight.providerStatus());
        assertFalse(insight.summary().isBlank());
        assertFalse(insight.riskExplanation().isBlank());
        assertFalse(insight.recommendations().isEmpty());
    }

    @Test
    void aiInsightShouldFallbackGracefullyWhenAiThrowsError() {
        mockStandardData();
        when(historyRepository.findEnrollmentWithMeta(101L)).thenReturn(Optional.of(enrollment2));
        when(aiTextClient.isConfigured()).thenReturn(true);
        when(aiTextClient.generateRecommendationJson(anyString(), anyList()))
                .thenThrow(new RuntimeException("Simulated Gemini outage"));

        AiInsightResponse insight = service.getAiInsight(101L);

        assertFalse(insight.generatedByAi());
        assertEquals("FALLBACK_RULE_BASED", insight.providerStatus());
        assertFalse(insight.recommendations().isEmpty());
    }

    @Test
    void refreshShouldUpsertDailySnapshotsWithoutIssuingCertificates() {
        mockStandardData();
        when(historyRepository.findAllByEnrollmentIdsAndDateAndModel(anyCollection(), any(), anyString()))
                .thenReturn(List.of());
        when(historyRepository.saveAll(anyList())).thenAnswer(inv -> inv.getArgument(0));

        RefreshForecastResponse refresh = service.refreshPredictions(null);

        assertEquals(2, refresh.processedEnrollments());
        assertEquals(2, refresh.snapshotsSaved());
        verify(historyRepository).saveAll(argThat(iterable -> {
            int count = 0;
            for (CertificatePredictionHistory ignored : iterable) count++;
            return count == 2;
        }));
        verify(certificateRepository, never()).save(any());
    }

    @Test
    void emptyEnrollmentsShouldReturnInsufficientDataWithoutFakeMetrics() {
        when(courseReportRepository.findAllCoursesWithMeta()).thenReturn(List.of(course1));
        when(historyRepository.findActiveEnrollmentsForCourses(anyCollection())).thenReturn(List.of());
        when(certificateRepository.countIssuedByDateAndCourseIds(anyCollection(), any(), any())).thenReturn(List.of());

        ForecastOverviewResponse response = service.getOverview(null, 30);

        assertEquals(0L, response.activeEnrollments());
        assertEquals(0L, response.expectedCertificates());
        assertNull(response.averageCompletionProbability());
        assertFalse(response.sufficientData());
    }

    @Test
    void nonAdminWithoutAccessibleCourseShouldBeDenied() {
        var studentAuth = new UsernamePasswordAuthenticationToken(
                "student@test.com", "N/A",
                List.of(new SimpleGrantedAuthority("ROLE_STUDENT"), new SimpleGrantedAuthority("CERTIFICATE_READ"))
        );
        SecurityContextHolder.getContext().setAuthentication(studentAuth);
        when(historyRepository.findEnrollmentWithMeta(100L)).thenReturn(Optional.of(enrollment1));

        assertThrows(AccessDeniedException.class, () -> service.getLearnerDetail(100L));
    }

    @Test
    void controllerShouldEnforceStaffAuthorizationAndExcludeStudentOnlyRead() {
        PreAuthorize annotation = CertificateForecastController.class.getAnnotation(PreAuthorize.class);
        assertNotNull(annotation);
        assertFalse(annotation.value().contains("CERTIFICATE_READ"),
                "Student role holds CERTIFICATE_READ, so forecast controller must not authorize on CERTIFICATE_READ alone");
        assertTrue(annotation.value().contains("ADMIN"));
    }

    @Test
    void bulkRemindAndCsvExportShouldWorkForHighRiskLearners() {
        mockStandardData();

        BulkReminderResponse bulk = service.sendBulkReminders(
                new BulkReminderRequest(null, PredictionRiskLevel.HIGH, null, null)
        );
        assertEquals(1, bulk.targetedCount());
        assertEquals(1, bulk.sentCount());
        verify(notificationService, times(1)).createOnce(eq(11L), anyString(), anyString(), anyString(), anyString());

        byte[] csvBytes = service.exportLearnersCsv(null, null, PredictionRiskLevel.HIGH, "risk", "desc");
        String csv = new String(csvBytes, java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(csv.startsWith("\uFEFFStudent Name,"));
        assertTrue(csv.contains("Binh Tran"));
        assertFalse(csv.contains("An Nguyen"));
    }
}
