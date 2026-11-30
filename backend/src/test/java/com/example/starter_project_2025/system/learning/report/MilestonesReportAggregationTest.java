package com.example.starter_project_2025.system.learning.report;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.certificate.Certificate;
import com.example.starter_project_2025.system.demo.certificate.CertificateRepository;
import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.demo.course.CourseLevel;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollment;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentService;
import com.example.starter_project_2025.system.demo.progress.LessonProgressRepository;
import com.example.starter_project_2025.system.demo.progress.LessonProgressService;
import com.example.starter_project_2025.system.exam.core.domain.ExamCategory;
import com.example.starter_project_2025.system.exam.result.dto.PublishedExamScoreDTO;
import com.example.starter_project_2025.system.exam.result.service.PublishedExamScoreService;
import com.example.starter_project_2025.system.learning.habits.HabitStatistics;
import com.example.starter_project_2025.system.learning.roadmap.LearningRoadmapService;
import com.example.starter_project_2025.system.learning.roadmap.RoadmapCatalog;
import com.example.starter_project_2025.system.learning.roadmap.RoadmapGoal;
import com.example.starter_project_2025.system.rbac.user.User;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MilestonesReportAggregationTest {

    @Mock CourseEnrollmentService enrollments;
    @Mock RoadmapCatalog catalog;
    @Mock LessonProgressService progress;
    @Mock LessonProgressRepository progressRepository;
    @Mock CertificateRepository certificates;
    @Mock LearningRoadmapService roadmaps;
    @Mock HabitStatistics habits;
    @Mock PublishedExamScoreService scores;

    @InjectMocks ReportAggregation aggregation;

    @Test
    void buildsRealPersonalBestsMilestonesAndMonthlySummary() {
        Long userId = 42L;
        User user = new User();
        user.setId(userId);
        UserPrincipal principal = mock(UserPrincipal.class);
        when(principal.getUser()).thenReturn(user);
        when(principal.getAuthorities()).thenReturn((List) List.of(
            new SimpleGrantedAuthority("LEARNER_ACCESS"),
            new SimpleGrantedAuthority("LEARNING_SELF_READ"),
            new SimpleGrantedAuthority("COURSE_READ"),
            new SimpleGrantedAuthority("LESSON_PROGRESS_READ"),
            new SimpleGrantedAuthority("EXAM_TAKE")
        ));

        ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
        LocalDate today = LocalDate.of(2026, 11, 30);
        when(habits.reportingZone()).thenReturn(zone);
        when(habits.reportingToday()).thenReturn(today);
        when(habits.allTimeStudyStats(userId)).thenReturn(new HabitStatistics.AllTimeStudyStats(
            82L * 3600L,
            0, // active streak currently reset
            14,
            LocalDate.of(2026, 10, 28),
            LocalDate.of(2026, 11, 15),
            20400L, // 5h 40m
            LocalDate.of(2026, 10, 21),
            null,
            null
        ));

        Course javaCourse = new Course();
        javaCourse.setId(101L);
        javaCourse.setName("Java Core");
        CourseEnrollment enrollment = CourseEnrollment.builder()
            .id(1L)
            .user(user)
            .course(javaCourse)
            .createdAt(LocalDateTime.of(2026, 8, 24, 10, 0))
            .build();
        when(enrollments.getMyCourses(userId)).thenReturn(List.of(enrollment));

        when(catalog.enrolledViews(userId)).thenReturn(List.of(
            new RoadmapCatalog.CourseView(101L, "Java Core", RoadmapCatalog.Status.COMPLETED, 1L, 100, 120L)
        ));

        Certificate cert = Certificate.builder()
            .id(11L)
            .user(user)
            .course(javaCourse)
            .issuedAt(LocalDate.of(2026, 10, 14))
            .build();
        when(certificates.findAllByUser_Id(userId)).thenReturn(List.of(cert));

        List<Object[]> completedRows = new ArrayList<>();
        for (int i = 1; i <= 10; i++) {
            LocalDateTime completedAt = i == 1
                ? LocalDateTime.of(2026, 9, 4, 9, 0)
                : LocalDateTime.of(2026, 10, 2, 10 + (i % 5), 0);
            completedRows.add(new Object[]{1L, 101L, "Java Core", "Lesson " + i, completedAt});
        }
        when(progressRepository.findAllCompletedByUserOrdered(userId)).thenReturn(completedRows);

        when(scores.findMyPublishedScores(userId)).thenReturn(List.of(
            new PublishedExamScoreDTO(
                5L, "Java Fundamentals Final", ExamCategory.QUIZ, 1,
                BigDecimal.valueOf(98), BigDecimal.valueOf(98), BigDecimal.valueOf(100),
                null, null, Instant.parse("2026-11-18T08:00:00Z"),
                77L, true, BigDecimal.valueOf(50), true
            )
        ));

        var phaseView = new LearningRoadmapService.PhaseView(
            "Phase 1: Core Java",
            1, 2,
            List.of(new RoadmapCatalog.CourseView(101L, "Java Core", RoadmapCatalog.Status.COMPLETED, 1L, 100, 120L)),
            "Master Java OOP",
            Map.of()
        );
        when(roadmaps.get(userId)).thenReturn(new LearningRoadmapService.RoadmapView(
            new RoadmapGoal("Backend Java Developer", CourseLevel.BEGINNER, 8, 8, 8),
            1L, 8, Instant.parse("2026-08-20T00:00:00Z"),
            List.of(phaseView), false, false, "RULE_BASED",
            "Backend Java Developer Roadmap", null, List.of(), List.of()
        ));

        var result = aggregation.milestonesDashboard(principal);

        assertThat(result.personalBests()).extracting(ReportData.PersonalBestRecord::value)
            .containsExactly("14 Days", "5h 40m", "9 Lessons", "98 / 100");
        assertThat(result.milestones()).hasSize(8);
        assertThat(result.milestones().stream().filter(ReportData.MilestoneItem::isUnlocked)).hasSize(6);

        var sevenDay = result.milestones().stream()
            .filter(m -> m.id().equals("ms-7-day-streak"))
            .findFirst().orElseThrow();
        assertThat(sevenDay.isUnlocked()).isTrue();
        assertThat(sevenDay.unlockedDate()).isEqualTo("Oct 21, 2026");

        var hundredHours = result.milestones().stream()
            .filter(m -> m.id().equals("ms-100-hours-studied"))
            .findFirst().orElseThrow();
        assertThat(hundredHours.isUnlocked()).isFalse();
        assertThat(hundredHours.currentProgress()).isEqualTo(82);

        assertThat(result.monthlySummary()).containsExactly(
            new ReportData.MonthlyAchievementStat("Jul 2026", 0),
            new ReportData.MonthlyAchievementStat("Aug 2026", 1),
            new ReportData.MonthlyAchievementStat("Sep 2026", 1),
            new ReportData.MonthlyAchievementStat("Oct 2026", 4),
            new ReportData.MonthlyAchievementStat("Nov 2026", 0)
        );
    }
}
