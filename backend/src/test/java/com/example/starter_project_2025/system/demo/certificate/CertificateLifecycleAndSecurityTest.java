package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.certificate.insights.CertificateInsightsController;
import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.demo.course.CourseAssessmentService;
import com.example.starter_project_2025.system.demo.course.CourseRepository;
import com.example.starter_project_2025.system.demo.coursepolicy.CourseCompletionRuleService;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollment;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentRepository;
import com.example.starter_project_2025.system.demo.lesson.Lesson;
import com.example.starter_project_2025.system.demo.lesson.LessonRepository;
import com.example.starter_project_2025.system.demo.progress.LessonProgress;
import com.example.starter_project_2025.system.demo.progress.LessonProgressRepository;
import com.example.starter_project_2025.system.demo.section.Section;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttempt;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttemptRepository;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttemptStatus;
import com.example.starter_project_2025.system.exam.core.domain.Exam;
import com.example.starter_project_2025.system.exam.core.domain.ExamRepository;
import com.example.starter_project_2025.system.exam.gradebook.GradebookPublishedItemRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class CertificateLifecycleAndSecurityTest {

    private CertificateRepository certificates;
    private CertificateMapper mapper;
    private LessonRepository lessons;
    private LessonProgressRepository progress;
    private CourseEnrollmentRepository enrollments;
    private CourseAssessmentService assessments;
    private CourseCompletionRuleService rules;
    private CertificateServiceImpl service;

    private Course course;
    private User studentA;
    private User studentB;
    private Lesson lesson1;
    private Lesson lesson2;

    @BeforeEach
    void setup() {
        certificates = mock(CertificateRepository.class);
        mapper = mock(CertificateMapper.class);
        lessons = mock(LessonRepository.class);
        progress = mock(LessonProgressRepository.class);
        enrollments = mock(CourseEnrollmentRepository.class);
        assessments = mock(CourseAssessmentService.class);
        rules = mock(CourseCompletionRuleService.class);


        service = new CertificateServiceImpl(
                certificates,
                mapper,
                mock(CourseRepository.class),
                mock(UserRepository.class),
                lessons,
                progress,
                enrollments,
                assessments,
                rules
        );

        course = Course.builder().id(1L).name("Java Spring Boot").instructor("Prof. Minh").build();
        studentA = User.builder().id(10L).firstName("Nguyen").lastName("Van A").email("a@test.com").build();
        studentB = User.builder().id(20L).firstName("Tran").lastName("Thi B").email("b@test.com").build();
        Section sec = Section.builder().id(100L).course(course).isActive(true).build();
        lesson1 = Lesson.builder().id(101L).section(sec).duration(30).isActive(true).build();
        lesson2 = Lesson.builder().id(102L).section(sec).duration(45).isActive(true).build();

        when(mapper.toResponse(any(Certificate.class))).thenAnswer(inv -> {
            Certificate c = inv.getArgument(0);
            CertificateDTO dto = CertificateDTO.builder()
                    .courseId(c.getCourse() != null ? c.getCourse().getId() : null)
                    .courseName(c.getCourse() != null ? c.getCourse().getName() : null)
                    .userId(c.getUser() != null ? c.getUser().getId() : null)
                    .status(c.effectiveStatus())
                    .revokedAt(c.getRevokedAt())
                    .revokedReason(c.getRevokedReason())
                    .revokedBy(c.getRevokedBy())
                    .verificationToken(c.getVerificationToken())
                    .build();
            dto.setId(c.getId());
            return dto;
        });
    }

    @AfterEach
    void cleanup() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void verifyShouldReturnActiveValidCertificateAndRevokedInvalidCertificate() {
        UUID token = UUID.randomUUID();
        Certificate cert = Certificate.builder()
                .id(42L)
                .user(studentA)
                .course(course)
                .verificationToken(token)
                .issuedAt(LocalDate.of(2026, 11, 20))
                .status(CertificateStatus.ACTIVE)
                .build();
        when(certificates.findByVerificationToken(token)).thenReturn(Optional.of(cert));
        when(lessons.findByCourseIdOrdered(1L)).thenReturn(List.of(lesson1, lesson2));

        CertificateVerificationDTO activeResult = service.verify(token);
        assertTrue(activeResult.valid());
        assertEquals(CertificateStatus.ACTIVE, activeResult.status());
        assertEquals("CERT-2026-000042", activeResult.credentialCode());
        assertEquals(75L, activeResult.totalDurationMinutes());
        assertEquals("Prof. Minh", activeResult.instructorName());

        when(certificates.findById(42L)).thenReturn(Optional.of(cert));
        when(certificates.save(any(Certificate.class))).thenAnswer(inv -> inv.getArgument(0));

        CertificateDTO revokedDto = service.revoke(42L, "Integrity review", "admin@test.com");
        assertEquals(CertificateStatus.REVOKED, revokedDto.getStatus());
        assertEquals("Integrity review", revokedDto.getRevokedReason());

        CertificateVerificationDTO revokedVerify = service.verify(token);
        assertFalse(revokedVerify.valid());
        assertEquals(CertificateStatus.REVOKED, revokedVerify.status());
        assertEquals("Integrity review", revokedVerify.revokedReason());

        CertificateDTO reinstated = service.reinstate(42L);
        assertEquals(CertificateStatus.ACTIVE, reinstated.getStatus());
        assertNull(reinstated.getRevokedReason());
    }

    @Test
    void revokeShouldRejectBlankReason() {
        Certificate cert = Certificate.builder().id(5L).user(studentA).course(course).build();
        when(certificates.findById(5L)).thenReturn(Optional.of(cert));

        assertThrows(ResponseStatusException.class, () -> service.revoke(5L, "   ", "admin@test.com"));
    }

    @Test
    void studentProgressTrackerShouldReportMissingLessonsAndExamRequirements() {
        CourseEnrollment enrollment = CourseEnrollment.builder()
                .id(300L).user(studentA).course(course).isActive(true).build();
        when(enrollments.findAllByUser_IdOrderByCreatedAtDesc(10L)).thenReturn(List.of(enrollment));
        when(certificates.findAllByUser_Id(10L)).thenReturn(List.of());
        when(lessons.findByCourseIdOrdered(1L)).thenReturn(List.of(lesson1, lesson2));
        when(progress.findAllByEnrollment_Id(300L))
                .thenReturn(List.of(LessonProgress.builder().lesson(lesson1).completed(true).build()));
        when(assessments.grade(1L, 10L))
                .thenReturn(new CourseAssessmentService.Grade(BigDecimal.valueOf(4.2), "FAILED", List.of()));
        when(assessments.plan(1L))
                .thenReturn(new CourseAssessmentService.Plan(BigDecimal.valueOf(100), true, List.of()));

        var result = service.getMyCertificateProgress(10L);

        assertEquals(1, result.size());
        var item = result.get(0);
        assertEquals(50.0, item.progressPercent());
        assertEquals(1, item.completedLessons());
        assertEquals(2, item.totalLessons());
        assertFalse(item.eligibleToIssue());
        assertEquals(2, item.missingRequirements().size());
    }

    @Test
    void syncEligibleShouldOnlyIssueForEligibleEnrollments() {
        CourseEnrollment eligibleEnrollment = CourseEnrollment.builder()
                .id(401L).user(studentA).course(course).isActive(true).build();
        CourseEnrollment ineligibleEnrollment = CourseEnrollment.builder()
                .id(402L).user(studentB).course(course).isActive(true).build();

        when(enrollments.findAllByCourse_Id(1L)).thenReturn(List.of(eligibleEnrollment, ineligibleEnrollment));
        when(certificates.existsByUser_IdAndCourse_Id(anyLong(), anyLong())).thenReturn(false);
        when(lessons.findByCourseIdOrdered(1L)).thenReturn(List.of(lesson1));
        when(progress.findAllByEnrollment_Id(401L))
                .thenReturn(List.of(LessonProgress.builder().lesson(lesson1).completed(true).build()));
        when(progress.findAllByEnrollment_Id(402L)).thenReturn(List.of());
        when(assessments.canComplete(1L, 10L)).thenReturn(true);
        when(assessments.canComplete(1L, 20L)).thenReturn(false);
        when(certificates.save(any(Certificate.class))).thenAnswer(inv -> inv.getArgument(0));

        var sync = service.syncEligibleCertificates(1L);

        assertEquals(2, sync.checkedEnrollments());
        assertEquals(1, sync.newlyIssuedCount());
        verify(certificates, times(1)).save(any(Certificate.class));
    }

    @Test
    void studentCannotAccessAnotherStudentsEnrollmentCertificate() {
        CourseEnrollment otherEnrollment = CourseEnrollment.builder()
                .id(500L).user(studentB).course(course).build();
        when(enrollments.findById(500L)).thenReturn(Optional.of(otherEnrollment));

        var principal = new UserPrincipal(
                studentA,
                List.of(new SimpleGrantedAuthority("ROLE_STUDENT"), new SimpleGrantedAuthority("CERTIFICATE_READ"))
        );
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, "N/A", principal.getAuthorities())
        );

        assertThrows(AccessDeniedException.class, () -> service.getByEnrollment(500L));
    }

    @Test
    void insightsControllerMustNotAllowStudentOnlyCertificateRead() {
        PreAuthorize annotation = CertificateInsightsController.class.getAnnotation(PreAuthorize.class);
        assertNotNull(annotation);
        assertFalse(annotation.value().contains("CERTIFICATE_READ"));
    }

    @Test
    void qrServiceShouldGenerateValidPngBytesAndResolveLanUrlWhenLocalhost() {
        CertificateQrService qrService = new CertificateQrService() {
            @Override
            protected String detectLanIpv4() {
                return "10.88.54.212";
            }
        };
        UUID token = UUID.randomUUID();
        qrService.setFrontendDomainForTest("http://localhost:5173");

        String localUrl = qrService.buildVerificationUrl(token, "http://localhost:5174");
        assertEquals("http://10.88.54.212:5174/verify-certificate/" + token, localUrl);

        qrService.setFrontendDomainForTest("https://lms.fams.edu.vn");
        String prodUrl = qrService.buildVerificationUrl(token, "http://localhost:5173");
        assertEquals("https://lms.fams.edu.vn/verify-certificate/" + token, prodUrl);

        byte[] png = qrService.generateVerificationQrPng(token, "http://localhost:5173");
        assertNotNull(png);
        assertTrue(png.length > 100);
        // PNG magic signature: 89 50 4E 47
        assertEquals((byte) 0x89, png[0]);
        assertEquals((byte) 'P', png[1]);
        assertEquals((byte) 'N', png[2]);
        assertEquals((byte) 'G', png[3]);
    }

    @Test
    void failedAssessmentBlocksIssuanceAndInvalidatesExistingCertificate() {
        ExamRepository examRepo = mock(ExamRepository.class);
        ExamAttemptRepository attemptRepo = mock(ExamAttemptRepository.class);
        GradebookPublishedItemRepository publishedRepo = mock(GradebookPublishedItemRepository.class);
        service.setAssessmentRepositoriesForTest(examRepo, attemptRepo, publishedRepo);

        // Scenario 1: Learner failed 1 required exam (55/100 < passScore 70/100) even if course overall average >= 5.0
        Exam finalExam = new Exam();
        finalExam.setId(77L);
        finalExam.setTitle("Final Exam");
        finalExam.setCourseWeight(BigDecimal.valueOf(100));
        finalExam.setMaxScore(BigDecimal.valueOf(100));
        finalExam.setPassScore(BigDecimal.valueOf(70));

        ExamAttempt failedAttempt = new ExamAttempt();
        failedAttempt.setExam(finalExam);
        failedAttempt.setStatus(ExamAttemptStatus.SUBMITTED);
        failedAttempt.setSubmittedAt(java.time.Instant.now());
        failedAttempt.setMaxScore(BigDecimal.valueOf(100));
        failedAttempt.setFinalScore(BigDecimal.valueOf(55));
        failedAttempt.setPassScore(BigDecimal.valueOf(70));

        when(examRepo.findByCourseLink(1L, null, null, false)).thenReturn(List.of(finalExam));
        when(publishedRepo.findByCourse_IdAndStudent_IdOrderByPositionAsc(1L, 10L)).thenReturn(List.of());
        when(attemptRepo.findAllByStudent_IdOrderByStartedAtDesc(10L)).thenReturn(List.of(failedAttempt));
        when(assessments.canComplete(1L, 10L)).thenReturn(true);
        when(assessments.grade(1L, 10L)).thenReturn(new CourseAssessmentService.Grade(BigDecimal.valueOf(5.5), "PASSED", List.of()));
        when(assessments.assessmentOutcomes(1L, 10L)).thenReturn(java.util.Map.of(77L, "FAILED"));

        CourseEnrollment enrollment = CourseEnrollment.builder()
                .id(600L).user(studentA).course(course).isActive(true).build();
        when(lessons.findByCourseIdOrdered(1L)).thenReturn(List.of(lesson1));
        when(progress.findAllByEnrollment_Id(600L))
                .thenReturn(List.of(LessonProgress.builder().lesson(lesson1).completed(true).build()));

        service.issueIfCourseCompleted(enrollment);
        verify(certificates, never()).save(any());

        UUID token = UUID.randomUUID();
        Certificate cert = Certificate.builder()
                .id(99L).user(studentA).course(course)
                .verificationToken(token).issuedAt(LocalDate.of(2026, 12, 1))
                .status(CertificateStatus.ACTIVE).build();
        when(certificates.findByVerificationToken(token)).thenReturn(Optional.of(cert));
        when(certificates.findAllByUser_Id(10L)).thenReturn(List.of(cert));

        assertFalse(service.verify(token).valid());
        assertTrue(service.getMyCertificates(10L).isEmpty());
    }

    @Test
    void passedIndividualExamsButInsufficientAverageStillBlocksCertificate() {
        CourseEnrollment enrollment = CourseEnrollment.builder()
                .id(601L).user(studentA).course(course).isActive(true).build();
        when(lessons.findByCourseIdOrdered(1L)).thenReturn(List.of(lesson1));
        when(progress.findAllByEnrollment_Id(601L))
                .thenReturn(List.of(LessonProgress.builder().lesson(lesson1).completed(true).build()));
        when(assessments.canComplete(1L, 10L)).thenReturn(false);
        when(assessments.grade(1L, 10L))
                .thenReturn(new CourseAssessmentService.Grade(BigDecimal.valueOf(4.5), "FAILED", List.of()));

        service.issueIfCourseCompleted(enrollment);
        verify(certificates, never()).save(any());
    }

    @Test
    void allLessonsAndAllRequiredAssessmentsPassedIssuesCertificate() {
        ExamRepository examRepo = mock(ExamRepository.class);
        ExamAttemptRepository attemptRepo = mock(ExamAttemptRepository.class);
        GradebookPublishedItemRepository publishedRepo = mock(GradebookPublishedItemRepository.class);
        service.setAssessmentRepositoriesForTest(examRepo, attemptRepo, publishedRepo);

        Exam finalExam = new Exam();
        finalExam.setId(88L);
        finalExam.setTitle("Final Exam");
        finalExam.setCourseWeight(BigDecimal.valueOf(100));
        finalExam.setMaxScore(BigDecimal.valueOf(100));
        finalExam.setPassScore(BigDecimal.valueOf(70));

        ExamAttempt passedAttempt = new ExamAttempt();
        passedAttempt.setExam(finalExam);
        passedAttempt.setStatus(ExamAttemptStatus.SUBMITTED);
        passedAttempt.setSubmittedAt(java.time.Instant.now());
        passedAttempt.setMaxScore(BigDecimal.valueOf(100));
        passedAttempt.setFinalScore(BigDecimal.valueOf(85));
        passedAttempt.setPassScore(BigDecimal.valueOf(70));

        when(examRepo.findByCourseLink(1L, null, null, false)).thenReturn(List.of(finalExam));
        when(publishedRepo.findByCourse_IdAndStudent_IdOrderByPositionAsc(1L, 10L)).thenReturn(List.of());
        when(attemptRepo.findAllByStudent_IdOrderByStartedAtDesc(10L)).thenReturn(List.of(passedAttempt));
        when(assessments.canComplete(1L, 10L)).thenReturn(true);
        when(assessments.grade(1L, 10L)).thenReturn(new CourseAssessmentService.Grade(BigDecimal.valueOf(8.5), "PASSED", List.of()));
        when(assessments.assessmentOutcomes(1L, 10L)).thenReturn(java.util.Map.of(88L, "PASSED"));

        CourseEnrollment enrollment = CourseEnrollment.builder()
                .id(602L).user(studentA).course(course).isActive(true).build();
        when(lessons.findByCourseIdOrdered(1L)).thenReturn(List.of(lesson1));
        when(progress.findAllByEnrollment_Id(602L))
                .thenReturn(List.of(LessonProgress.builder().lesson(lesson1).completed(true).build()));
        when(certificates.existsByUser_IdAndCourse_Id(10L, 1L)).thenReturn(false);
        when(certificates.save(any(Certificate.class))).thenAnswer(inv -> inv.getArgument(0));

        service.issueIfCourseCompleted(enrollment);
        verify(certificates, times(1)).save(any(Certificate.class));
    }
}
