package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.system.demo.course.*;
import com.example.starter_project_2025.system.demo.coursepolicy.CourseCompletionRuleService;
import com.example.starter_project_2025.system.demo.enrollment.*;
import com.example.starter_project_2025.system.demo.lesson.*;
import com.example.starter_project_2025.system.demo.progress.*;
import com.example.starter_project_2025.system.demo.section.Section;
import com.example.starter_project_2025.system.rbac.user.*;

import org.junit.jupiter.api.*;
import java.util.*;

import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.any;

class CertificateAssessmentEligibilityTest {

    CertificateRepository certificates = mock(CertificateRepository.class);
    LessonRepository lessons = mock(LessonRepository.class);
    LessonProgressRepository progress = mock(LessonProgressRepository.class);
    CourseAssessmentService grades = mock(CourseAssessmentService.class);
    CourseEnrollmentRepository enrollments = mock(CourseEnrollmentRepository.class);

    CourseCompletionRuleService completionRules =
            mock(CourseCompletionRuleService.class);

    CertificateServiceImpl service = new CertificateServiceImpl(
            certificates,
            mock(CertificateMapper.class),
            mock(CourseRepository.class),
            mock(UserRepository.class),
            lessons,
            progress,
            enrollments,
            grades,
            completionRules
    );

    CourseEnrollment enrollment;

    @BeforeEach
    void setup() {
        // Default course rule (100 percent of lessons + assessments) so these tests keep their old meaning.
        when(completionRules.get(any())).thenReturn(new com.example.starter_project_2025.system.demo.coursepolicy.CoursePolicyDTO.CompletionRuleResponse(100, true, false));
        when(completionRules.isComplete(any(), org.mockito.ArgumentMatchers.anyInt(), org.mockito.ArgumentMatchers.anyInt(), any())).thenAnswer(inv -> {
            int active = inv.getArgument(1);
            int done = inv.getArgument(2);
            java.util.function.BooleanSupplier assessmentsOk = inv.getArgument(3);
            return com.example.starter_project_2025.system.demo.coursepolicy.CompletionRuleLogic.lessonsDone(active, done, 100)
                    && assessmentsOk.getAsBoolean();
        });

        Course course = Course.builder().id(1L).build();

        enrollment = CourseEnrollment.builder()
                .id(2L)
                .course(course)
                .user(User.builder().id(3L).build())
                .build();

        Lesson lesson = Lesson.builder()
                .id(4L)
                .section(Section.builder().course(course).build())
                .build();

        when(lessons.findByCourseIdOrdered(1L))
                .thenReturn(List.of(lesson));

        when(progress.findAllByEnrollment_Id(2L))
                .thenReturn(List.of(
                        LessonProgress.builder()
                                .lesson(lesson)
                                .completed(true)
                                .build()
                ));
    }

    @Test
    void lessonCompletionAloneCannotIssueCertificateForFailedOrPendingGrade() {
        service.issueIfCourseCompleted(enrollment);

        verify(certificates, never()).save(any());
    }

    @Test
    void passedCourseAndCompletedLessonsCanIssueCertificate() {
        when(grades.canComplete(1L, 3L)).thenReturn(true);

        service.issueIfCourseCompleted(enrollment);

        verify(certificates).save(any());
    }
}