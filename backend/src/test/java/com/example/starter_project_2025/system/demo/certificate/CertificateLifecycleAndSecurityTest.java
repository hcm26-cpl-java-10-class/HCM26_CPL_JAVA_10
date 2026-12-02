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

        // Default course rule (100 percent of lessons + assessments) so these tests keep their old meaning.
        when(rules.get(any())).thenReturn(new com.example.starter_project_2025.system.demo.coursepolicy.CoursePolicyDTO.CompletionRuleResponse(100, true, false));
        when(rules.isComplete(any(), org.mockito.ArgumentMatchers.anyInt(), org.mockito.ArgumentMatchers.anyInt(), any())).thenAnswer(inv -> {
            int active = inv.getArgument(1);
            int done = inv.getArgument(2);
            java.util.function.BooleanSupplier assessmentsOk = inv.getArgument(3);
            return com.example.starter_project_2025.system.demo.coursepolicy.CompletionRuleLogic.lessonsDone(active, done, 100)
                    && assessmentsOk.getAsBoolean();
        });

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
    void qrServiceShouldGenerateValidPngBytes() {
        CertificateQrService qrService = new CertificateQrService();
        byte[] png = qrService.generateVerificationQrPng(UUID.randomUUID());

        assertNotNull(png);
        assertTrue(png.length > 100);
        // PNG magic signature: 89 50 4E 47
        assertEquals((byte) 0x89, png[0]);
        assertEquals((byte) 'P', png[1]);
        assertEquals((byte) 'N', png[2]);
        assertEquals((byte) 'G', png[3]);
    }
}