package com.example.starter_project_2025.system.learning.report;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.certificate.Certificate;
import com.example.starter_project_2025.system.demo.certificate.CertificateRepository;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollment;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentService;
import com.example.starter_project_2025.system.demo.progress.LessonProgressService;
import com.example.starter_project_2025.system.demo.progress.LessonProgressRepository;
import com.example.starter_project_2025.system.exam.result.dto.PublishedExamScoreDTO;
import com.example.starter_project_2025.system.exam.result.service.PublishedExamScoreService;
import com.example.starter_project_2025.system.learning.habits.HabitStatistics;
import com.example.starter_project_2025.system.learning.roadmap.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.*;
import java.util.stream.Collectors;
import static com.example.starter_project_2025.system.learning.report.ReportData.*;

@Service
@RequiredArgsConstructor
class ReportAggregation {
    private static final DateTimeFormatter DISPLAY_DATE = DateTimeFormatter.ofPattern("MMM dd, yyyy", Locale.ENGLISH);
    private static final DateTimeFormatter DISPLAY_SHORT_DATE = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH);
    private static final DateTimeFormatter DISPLAY_MONTH = DateTimeFormatter.ofPattern("MMM yyyy", Locale.ENGLISH);

    private final CourseEnrollmentService enrollments;
    private final RoadmapCatalog catalog;
    private final LessonProgressService progress;
    private final LessonProgressRepository progressRepository;
    private final CertificateRepository certificates;
    private final LearningRoadmapService roadmaps;
    private final HabitStatistics habits;
    private final PublishedExamScoreService scores;

    static Set<Section> sections(UserPrincipal principal) {
        var result = EnumSet.allOf(Section.class);
        if (!has(principal, "COURSE_READ")) result.removeAll(Set.of(Section.COURSES, Section.ROADMAP));
        if (!has(principal, "EXAM_TAKE")) result.remove(Section.ASSESSMENTS);
        return result;
    }

    static boolean has(UserPrincipal principal, String permission) {
        return principal.getAuthorities().stream().anyMatch(grant -> permission.equals(grant.getAuthority()));
    }

    @Transactional(readOnly = true)
    public Snapshot snapshot(UserPrincipal principal, Input input, Set<Section> sections) {
        Long owner = principal.getUser().getId();
        boolean canReadProgress = has(principal, "LESSON_PROGRESS_READ") && has(principal, "COURSE_READ");
        List<String> limitations = new ArrayList<>();
        Overview overview = null;
        List<Course> courses = null;
        if (sections.contains(Section.OVERVIEW) || sections.contains(Section.COURSES)) {
            var rows = enrollments.getMyCourses(owner);
            var views = canReadProgress ? catalog.enrolledViews(owner).stream()
                .collect(Collectors.toMap(RoadmapCatalog.CourseView::enrollmentId, v -> v)) : Map.<Long,RoadmapCatalog.CourseView>of();
            int enrolledInPeriod = 0;
            List<Course> measured = new ArrayList<>();
            for (var row : rows) {
                var enrolledOn = row.getCreatedAt() == null ? null : row.getCreatedAt().toLocalDate();
                if (enrolledOn != null && inside(enrolledOn, input)) enrolledInPeriod++;
                var view = views.get(row.getId());
                var lessons = sections.contains(Section.COURSES) && canReadProgress ? progress.getProgress(owner, row.getId()) : null;
                String courseName = row.getCourse().getName();
                if (courseName == null || courseName.isBlank()) {
                    courseName = view != null && view.title() != null ? view.title() : "Course #" + row.getCourse().getId();
                }
                String courseStatus = view == null ? "UNKNOWN" : view.status().name();
                Integer coursePercent = view == null ? null : (view.status() == RoadmapCatalog.Status.COMPLETED ? 100 : view.progressPercent());
                measured.add(new Course(row.getCourse().getId(), courseName, enrolledOn,
                    courseStatus, coursePercent,
                    lessons == null || lessons.totalLessons() == 0 ? null : lessons.completedLessons(),
                    lessons == null || lessons.totalLessons() == 0 ? null : lessons.totalLessons()));
            }
            if (sections.contains(Section.OVERVIEW)) overview = overview(measured, enrolledInPeriod);
            if (sections.contains(Section.COURSES)) courses = measured;
            limitations.add("COURSE_STATUS_CURRENT");
            if (!canReadProgress) limitations.add("COURSE_PROGRESS_UNAVAILABLE");
        }

        var study = sections.contains(Section.STUDY) || sections.contains(Section.OBJECTIVES)
            ? habits.report(owner, input.from(), input.to(), input.type() != Type.WEEKLY
                && (input.type() != Type.CUSTOM || input.from().plusDays(27).isBefore(input.to()))) : null;
        var objectiveStats = sections.contains(Section.OBJECTIVES) ? study.objectives() : null;
        if (objectiveStats != null) limitations.add("OBJECTIVE_STATUS_CURRENT");
        if (sections.contains(Section.STUDY)) limitations.add("STUDY_SELF_REPORTED");
        Roadmap roadmap = sections.contains(Section.ROADMAP) ? roadmap(owner, canReadProgress) : null;
        if (sections.contains(Section.ROADMAP)) limitations.add(roadmap == null ? "ROADMAP_UNAVAILABLE" : "ROADMAP_CURRENT");
        Assessments assessments = sections.contains(Section.ASSESSMENTS) ? assessment(owner, input) : null;
        if (assessments != null) limitations.add("PUBLISHED_ASSESSMENTS_ONLY");
        var reportStudy = sections.contains(Section.STUDY) ? study : null;
        if (reportStudy != null && !has(principal, "COURSE_READ")) {
            reportStudy = new HabitStatistics.ReportStudy(study.actualSeconds(), study.timerSeconds(),
                study.selfReportedSeconds(), study.plannedSeconds(), study.remainingSeconds(), study.coveredActualSeconds(),
                study.achievement(), study.coveredDays(), study.activeDays(), study.averageActiveDaySeconds(),
                study.currentStreak(), study.longestStreak(), study.days(), study.weeks(), List.of(), null);
        }
        return new Snapshot(principal.getUser().getFullName(), overview, courses, reportStudy,
            roadmap, objectiveStats, assessments, limitations);
    }

    static Overview overview(List<Course> rows, int enrolledInPeriod) {
        int completed = (int) rows.stream().filter(row -> "COMPLETED".equals(row.status())).count();
        int inProgress = (int) rows.stream().filter(row -> "IN_PROGRESS".equals(row.status())).count();
        int notStarted = (int) rows.stream().filter(row -> "ENROLLED".equals(row.status())).count();
        var measured = rows.stream().map(Course::percent).filter(Objects::nonNull).toList();
        return new Overview(rows.size(), enrolledInPeriod, completed, inProgress, notStarted,
            rows.size() - completed - inProgress - notStarted, rate(completed, rows.size()),
            measured.isEmpty() ? null : measured.stream().mapToInt(Integer::intValue).average().orElseThrow(), measured.size());
    }

    static Double rate(int count, int total) { return total == 0 ? null : 100.0 * count / total; }

    private Roadmap roadmap(Long owner, boolean canReadProgress) {
        var plan = roadmaps.get(owner);
        if (plan.goal() == null) return null;
        boolean chosenCurrent = false;
        int complete = 0;
        List<Phase> phases = new ArrayList<>();
        for (var phase : plan.phases()) {
            boolean done = canReadProgress && !phase.courses().isEmpty() && phase.courses().stream()
                .allMatch(course -> course.status() == RoadmapCatalog.Status.COMPLETED);
            boolean hasNext = phase.courses().stream().anyMatch(course ->
                course.status() != RoadmapCatalog.Status.COMPLETED && course.status() != RoadmapCatalog.Status.UNAVAILABLE);
            String status = !canReadProgress ? "UNKNOWN" : done ? "COMPLETED"
                : !chosenCurrent && hasNext ? "CURRENT" : "UPCOMING";
            if ("CURRENT".equals(status)) chosenCurrent = true;
            if (done) complete++;
            var courses = phase.courses().stream().map(course -> new Course(course.id(), course.title(), null,
                course.status() == RoadmapCatalog.Status.UNAVAILABLE || canReadProgress ? course.status().name() : "UNKNOWN",
                canReadProgress ? course.progressPercent() : null, null, null)).toList();
            phases.add(new Phase(phase.title(), phase.startWeek(), phase.endWeek(), status, phase.objective(), courses));
        }
        return new Roadmap(plan.goal().careerGoal(), plan.goal().currentLevel().name(), plan.title(), plan.revision(),
            plan.generatedAt(), plan.targetWeeks(), plan.goal().targetWeeks() * plan.goal().hoursPerWeek() * 60L,
            complete, canReadProgress ? rate(complete, phases.size()) : null, phases);
    }

    private Assessments assessment(Long owner, Input input) {
        ZoneId zone = habits.reportingZone();
        var results = scores.findMyPublishedScores(owner).stream()
            .filter(row -> row.resultPublished() && row.finalScore() != null && row.maxScore() != null
                && row.maxScore().signum() > 0 && row.submittedAt() != null
                && inside(LocalDate.ofInstant(row.submittedAt(), zone), input))
            .map(row -> new Score(row.examTitle(), row.submittedAt(), row.finalScore(), row.maxScore(),
                row.finalScore().multiply(BigDecimal.valueOf(100)).divide(row.maxScore(), 4, RoundingMode.HALF_UP)))
            .toList();
        BigDecimal average = results.isEmpty() ? null : results.stream().map(Score::percent).reduce(BigDecimal.ZERO, BigDecimal::add)
            .divide(BigDecimal.valueOf(results.size()), 2, RoundingMode.HALF_UP);
        return new Assessments(results.size(), average, results);
    }

    private boolean inside(LocalDate date, Input input) { return !date.isBefore(input.from()) && !date.isAfter(input.to()); }

    @Transactional(readOnly = true)
    public PerformanceDashboard performanceDashboard(UserPrincipal principal, LocalDate from, LocalDate to, Long courseId) {
        var zone = habits.reportingZone();
        LocalDate end = to != null ? to : LocalDate.now(zone);
        LocalDate start = from != null ? from : end.minusDays(29);
        if (start.isAfter(end)) throw new IllegalArgumentException("Start date must not be after end date");
        var input = new Input(UUID.randomUUID(), "Performance", Type.CUSTOM, start, end, Mode.STANDARD, Language.EN,
            EnumSet.of(Section.OVERVIEW, Section.COURSES, Section.ROADMAP, Section.ASSESSMENTS));
        var allowed = sections(principal);
        allowed.retainAll(Set.of(Section.OVERVIEW, Section.COURSES, Section.ROADMAP, Section.ASSESSMENTS));
        var snap = snapshot(principal, input, allowed);
        var courses = snap.courses();
        if (courseId != null && courses != null) {
            courses = courses.stream().filter(c -> courseId.equals(c.id())).toList();
        }
        var history = has(principal, "LESSON_PROGRESS_READ") && has(principal, "COURSE_READ")
            ? progressOverTime(principal.getUser().getId(), courseId, start, end, zone, snap.courses())
            : new ProgressOverTime(List.of(), List.of(), List.of());
        return new PerformanceDashboard(start, end, zone.getId(), snap.overview(), courses,
            snap.roadmap(), snap.assessments(), snap.limitations(), history);
    }

    private ProgressOverTime progressOverTime(Long userId, Long courseId, LocalDate start, LocalDate end, ZoneId zone,
                                               List<Course> courses) {
        var times = progressRepository.findCompletionTimes(userId, courseId,
            start.atStartOfDay(zone).toLocalDateTime(), end.plusDays(1).atStartOfDay(zone).toLocalDateTime());
        if (times.isEmpty()) return new ProgressOverTime(List.of(), List.of(), List.of());

        var dayCounts = new TreeMap<LocalDate, Long>();
        for (var time : times) dayCounts.merge(time.toLocalDate(), 1L, Long::sum);
        long totalLessons = courses == null ? 0 : courses.stream()
            .filter(course -> courseId == null || courseId.equals(course.id()))
            .map(Course::totalLessons).filter(Objects::nonNull).mapToLong(Integer::longValue).sum();
        if (totalLessons == 0) return new ProgressOverTime(List.of(), List.of(), List.of());

        var daily = new ArrayList<ProgressPoint>();
        long completed = 0;
        for (var entry : dayCounts.entrySet()) {
            completed += entry.getValue();
            daily.add(new ProgressPoint(entry.getKey().toString(), percentage(completed, totalLessons)));
        }
        var weekly = rollupProgress(daily, ChronoUnit.WEEKS);
        var monthly = rollupProgress(daily, ChronoUnit.MONTHS);
        return new ProgressOverTime(daily, weekly, monthly);
    }

    private List<ProgressPoint> rollupProgress(List<ProgressPoint> daily, ChronoUnit unit) {
        var latest = new TreeMap<LocalDate, ProgressPoint>();
        for (var point : daily) {
            var date = LocalDate.parse(point.date());
            var bucket = unit == ChronoUnit.WEEKS
                ? date.with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                : date.withDayOfMonth(1);
            latest.put(bucket, new ProgressPoint(bucket.toString(), point.progress()));
        }
        return List.copyOf(latest.values());
    }

    private double percentage(long completed, long total) {
        return Math.min(100.0, Math.round(completed * 1000.0 / total) / 10.0);
    }

    @Transactional(readOnly = true)
    public GoalsHabitsDashboard goalsHabitsDashboard(UserPrincipal principal, LocalDate from, LocalDate to) {
        var zone = habits.reportingZone();
        LocalDate end = to != null ? to : LocalDate.now(zone);
        LocalDate start = from != null ? from : end.minusDays(29);
        if (start.isAfter(end)) throw new IllegalArgumentException("Start date must not be after end date");
        var input = new Input(UUID.randomUUID(), "Goals & Habits", Type.CUSTOM, start, end, Mode.STANDARD, Language.EN,
            EnumSet.of(Section.STUDY, Section.OBJECTIVES));
        var snap = snapshot(principal, input, EnumSet.of(Section.STUDY, Section.OBJECTIVES));
        return new GoalsHabitsDashboard(start, end, zone.getId(), snap.study(), snap.objectives(), snap.limitations());
    }

    private record CompletedLessonRecord(Long courseId, String courseName, String lessonTitle, LocalDate completedDate) {}

    private record CourseCompletionInfo(String courseName, LocalDate completedDate) {}

    private record BuiltMilestone(MilestoneItem item, LocalDate unlockedLocalDate) {}

    @Transactional(readOnly = true)
    public MilestonesDashboard milestonesDashboard(UserPrincipal principal) {
        Long owner = principal.getUser().getId();
        ZoneId zone = habits.reportingZone();
        LocalDate today = habits.reportingToday();

        boolean canReadCourses = has(principal, "COURSE_READ");
        boolean canReadProgress = has(principal, "LESSON_PROGRESS_READ") && canReadCourses;
        boolean canReadExams = has(principal, "EXAM_TAKE");

        var studyStats = habits.allTimeStudyStats(owner);

        List<CourseEnrollment> userEnrollments = canReadCourses ? enrollments.getMyCourses(owner) : List.of();
        List<RoadmapCatalog.CourseView> enrolledViews = canReadProgress ? catalog.enrolledViews(owner) : List.of();
        List<Certificate> userCertificates = canReadCourses ? certificates.findAllByUser_Id(owner) : List.of();
        List<CompletedLessonRecord> completedLessons = canReadProgress
            ? progressRepository.findAllCompletedByUserOrdered(owner).stream()
                .map(row -> new CompletedLessonRecord(
                    (Long) row[1],
                    Objects.toString(row[2], "Course #" + row[1]),
                    Objects.toString(row[3], "Lesson"),
                    toReportDate((LocalDateTime) row[4], zone)
                ))
                .toList()
            : List.of();

        List<PublishedExamScoreDTO> publishedScores = canReadExams
            ? scores.findMyPublishedScores(owner).stream()
                .filter(s -> s.resultPublished() && s.finalScore() != null && s.maxScore() != null && s.maxScore().signum() > 0)
                .toList()
            : List.of();

        var roadmapView = canReadCourses ? roadmaps.get(owner) : null;

        List<PersonalBestRecord> personalBests = buildPersonalBests(studyStats, completedLessons, publishedScores);
        List<BuiltMilestone> builtMilestones = buildMilestones(
            studyStats, userEnrollments, enrolledViews, userCertificates, completedLessons, roadmapView, canReadProgress, zone, today
        );
        List<MilestoneItem> milestones = builtMilestones.stream().map(BuiltMilestone::item).toList();
        List<MonthlyAchievementStat> monthlySummary = buildMonthlySummary(builtMilestones, today);

        return new MilestonesDashboard(personalBests, milestones, monthlySummary);
    }

    private List<PersonalBestRecord> buildPersonalBests(
        HabitStatistics.AllTimeStudyStats studyStats,
        List<CompletedLessonRecord> completedLessons,
        List<PublishedExamScoreDTO> publishedScores
    ) {
        String streakVal = studyStats.longestStreak() + (studyStats.longestStreak() == 1 ? " Day" : " Days");
        String streakContext = studyStats.longestStreakEndDate() != null
            ? "Achieved " + studyStats.longestStreakEndDate().format(DISPLAY_MONTH)
            : "No streak recorded yet";

        String studyDayVal = formatDuration(studyStats.maxDaySeconds());
        String studyDayContext = studyStats.maxDayDate() != null
            ? studyStats.maxDayDate().format(DISPLAY_DATE)
            : "No study sessions recorded";

        Map<LocalDate, Long> lessonsByWeek = new LinkedHashMap<>();
        for (var lesson : completedLessons) {
            LocalDate weekStart = lesson.completedDate().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            lessonsByWeek.merge(weekStart, 1L, Long::sum);
        }
        var bestWeek = lessonsByWeek.entrySet().stream()
            .max(Map.Entry.<LocalDate, Long>comparingByValue()
                .thenComparing(Map.Entry.comparingByKey()))
            .orElse(null);
        long bestWeekCount = bestWeek != null ? bestWeek.getValue() : 0L;
        String lessonsVal = bestWeekCount + (bestWeekCount == 1 ? " Lesson" : " Lessons");
        String lessonsContext = bestWeek != null
            ? "Week of " + bestWeek.getKey().format(DISPLAY_SHORT_DATE)
            : "No lessons completed yet";

        var bestScore = publishedScores.stream()
            .max(Comparator.comparing((PublishedExamScoreDTO s) ->
                    s.finalScore().divide(s.maxScore(), 6, RoundingMode.HALF_UP))
                .thenComparing(PublishedExamScoreDTO::submittedAt, Comparator.nullsFirst(Comparator.naturalOrder())))
            .orElse(null);
        String scoreVal = bestScore != null
            ? formatScore(bestScore.finalScore()) + " / " + formatScore(bestScore.maxScore())
            : "--";
        String scoreContext = bestScore != null ? bestScore.examTitle() : "No published assessments yet";

        return List.of(
            new PersonalBestRecord("pb-longest-streak", "Longest Learning Streak", streakVal, streakContext, "streak"),
            new PersonalBestRecord("pb-most-study-day", "Most Study Hours in a Day", studyDayVal, studyDayContext, "time"),
            new PersonalBestRecord("pb-most-lessons-week", "Most Lessons in a Week", lessonsVal, lessonsContext, "lessons"),
            new PersonalBestRecord("pb-highest-score", "Highest Assessment Score", scoreVal, scoreContext, "score")
        );
    }

    private List<BuiltMilestone> buildMilestones(
        HabitStatistics.AllTimeStudyStats studyStats,
        List<CourseEnrollment> userEnrollments,
        List<RoadmapCatalog.CourseView> enrolledViews,
        List<Certificate> userCertificates,
        List<CompletedLessonRecord> completedLessons,
        LearningRoadmapService.RoadmapView roadmapView,
        boolean canReadProgress,
        ZoneId zone,
        LocalDate today
    ) {
        List<BuiltMilestone> list = new ArrayList<>();

        // 1. First Course Enrolled
        var earliestEnrollment = userEnrollments.stream()
            .filter(e -> e.getCreatedAt() != null)
            .min(Comparator.comparing(CourseEnrollment::getCreatedAt).thenComparing(CourseEnrollment::getId))
            .orElse(null);
        list.add(builtMilestone(
            "ms-first-course-enrolled",
            "First Course Enrolled",
            "Take the first step by enrolling in your first online course.",
            "COURSE",
            earliestEnrollment != null ? toReportDate(earliestEnrollment.getCreatedAt(), zone) : null,
            earliestEnrollment != null ? "Enrolled in " + earliestEnrollment.getCourse().getName() : null,
            userEnrollments.isEmpty() ? 0 : 1,
            1,
            "course"
        ));

        // 2. First Lesson Completed
        var firstLesson = completedLessons.isEmpty() ? null : completedLessons.get(0);
        list.add(builtMilestone(
            "ms-first-lesson-completed",
            "First Lesson Completed",
            "Finish your very first lesson and record your initial progress.",
            "COURSE",
            firstLesson != null ? firstLesson.completedDate() : null,
            firstLesson != null ? "Completed \"" + firstLesson.lessonTitle() + "\" in " + firstLesson.courseName() : null,
            completedLessons.isEmpty() ? 0 : 1,
            1,
            "lesson"
        ));

        // 3. 10 Lessons Completed
        int totalLessonsCompleted = completedLessons.size();
        var tenthLesson = totalLessonsCompleted >= 10 ? completedLessons.get(9) : null;
        list.add(builtMilestone(
            "ms-10-lessons-completed",
            "10 Lessons Completed",
            "Complete at least 10 lessons across your enrolled courses.",
            "COURSE",
            tenthLesson != null ? tenthLesson.completedDate() : null,
            tenthLesson != null ? "Completed 10 lessons (10th: \"" + tenthLesson.lessonTitle() + "\")" : null,
            Math.min(totalLessonsCompleted, 10),
            10,
            "lessons"
        ));

        // 4. First Course Completed
        Map<Long, LocalDate> maxCompletedDateByCourse = new HashMap<>();
        for (var lesson : completedLessons) {
            maxCompletedDateByCourse.merge(lesson.courseId(), lesson.completedDate(),
                (a, b) -> a.isAfter(b) ? a : b);
        }
        Map<Long, LocalDate> certDateByCourse = new HashMap<>();
        for (var cert : userCertificates) {
            if (cert.getCourse() != null && cert.getIssuedAt() != null) {
                certDateByCourse.merge(cert.getCourse().getId(), cert.getIssuedAt(),
                    (a, b) -> a.isBefore(b) ? a : b);
            }
        }
        Map<Long, CourseEnrollment> enrollmentByCourse = new HashMap<>();
        for (var e : userEnrollments) {
            enrollmentByCourse.putIfAbsent(e.getCourse().getId(), e);
        }

        List<CourseCompletionInfo> completedCourses = new ArrayList<>();
        for (var cert : userCertificates) {
            if (cert.getCourse() != null) {
                LocalDate date = cert.getIssuedAt() != null ? cert.getIssuedAt()
                    : maxCompletedDateByCourse.getOrDefault(cert.getCourse().getId(), today);
                completedCourses.add(new CourseCompletionInfo(cert.getCourse().getName(), date));
            }
        }
        for (var view : enrolledViews) {
            if (view.status() == RoadmapCatalog.Status.COMPLETED && !certDateByCourse.containsKey(view.id())) {
                LocalDate date = maxCompletedDateByCourse.get(view.id());
                if (date == null) {
                    var enr = enrollmentByCourse.get(view.id());
                    date = enr != null && enr.getLastAccessedAt() != null
                        ? toReportDate(enr.getLastAccessedAt(), zone) : today;
                }
                completedCourses.add(new CourseCompletionInfo(view.title(), date));
            }
        }
        var firstCompletedCourse = completedCourses.stream()
            .min(Comparator.comparing(CourseCompletionInfo::completedDate))
            .orElse(null);
        int highestCourseProgress = enrolledViews.stream()
            .map(RoadmapCatalog.CourseView::progressPercent)
            .filter(Objects::nonNull)
            .mapToInt(Integer::intValue)
            .max()
            .orElse(0);
        list.add(builtMilestone(
            "ms-first-course-completed",
            "First Course Completed",
            "Reach 100% completion on your first enrolled course.",
            "COURSE",
            firstCompletedCourse != null ? firstCompletedCourse.completedDate() : null,
            firstCompletedCourse != null ? "Completed " + firstCompletedCourse.courseName() + " (100%)" : null,
            firstCompletedCourse != null ? 100 : highestCourseProgress,
            100,
            "%"
        ));

        // 5. 7-Day Learning Streak (permanently preserved once reached in history)
        list.add(builtMilestone(
            "ms-7-day-streak",
            "7-Day Learning Streak",
            "Study consistently for 7 consecutive days without missing a session.",
            "STREAK",
            studyStats.sevenDayStreakUnlockedOn(),
            studyStats.sevenDayStreakUnlockedOn() != null
                ? "Maintained 7 consecutive active learning days (permanently unlocked)"
                : null,
            Math.min(studyStats.longestStreak(), 7),
            7,
            "days"
        ));

        // 6. Learning Roadmap Phase Completed
        LocalDate phaseUnlockedDate = null;
        String phaseUnlockedContext = null;
        if (roadmapView != null && canReadProgress) {
            String roadmapLabel = roadmapView.title() != null && !roadmapView.title().isBlank()
                ? roadmapView.title()
                : roadmapView.goal() != null ? roadmapView.goal().careerGoal() + " Roadmap" : "Learning Roadmap";
            for (var phase : roadmapView.phases()) {
                boolean done = !phase.courses().isEmpty() && phase.courses().stream()
                    .allMatch(c -> c.status() == RoadmapCatalog.Status.COMPLETED);
                if (done) {
                    LocalDate candidateDate = phase.courses().stream()
                        .map(c -> certDateByCourse.getOrDefault(c.id(), maxCompletedDateByCourse.get(c.id())))
                        .filter(Objects::nonNull)
                        .max(LocalDate::compareTo)
                        .orElse(roadmapView.generatedAt() != null
                            ? LocalDate.ofInstant(roadmapView.generatedAt(), zone) : today);
                    if (phaseUnlockedDate == null || candidateDate.isBefore(phaseUnlockedDate)) {
                        phaseUnlockedDate = candidateDate;
                        phaseUnlockedContext = "Completed " + phase.title() + " in " + roadmapLabel;
                    }
                }
            }
        }
        list.add(builtMilestone(
            "ms-roadmap-phase",
            "Learning Roadmap Phase Completed",
            "Complete an entire phase in your personalized career learning roadmap.",
            "ROADMAP",
            phaseUnlockedDate,
            phaseUnlockedContext,
            phaseUnlockedDate != null ? 1 : 0,
            1,
            "phase"
        ));

        // 7. 100 Hours Studied
        int totalHours = (int) (studyStats.totalSeconds() / 3600L);
        list.add(builtMilestone(
            "ms-100-hours-studied",
            "100 Hours Studied",
            "Accumulate 100 total recorded study hours across all courses.",
            "STUDY_TIME",
            studyStats.hundredHoursUnlockedOn(),
            studyStats.hundredHoursUnlockedOn() != null ? "Reached 100 cumulative study hours" : null,
            Math.min(totalHours, 100),
            100,
            "hrs"
        ));

        // 8. 30-Day Learning Streak
        list.add(builtMilestone(
            "ms-30-day-streak",
            "30-Day Learning Streak",
            "Build an unstoppable habit by studying 30 days in a row.",
            "STREAK",
            studyStats.thirtyDayStreakUnlockedOn(),
            studyStats.thirtyDayStreakUnlockedOn() != null
                ? "Maintained 30 consecutive active learning days"
                : null,
            Math.min(studyStats.longestStreak(), 30),
            30,
            "days"
        ));

        // Sort unlocked newest-first, followed by in-progress items
        list.sort(Comparator
            .comparing((BuiltMilestone b) -> b.item().isUnlocked()).reversed()
            .thenComparing(BuiltMilestone::unlockedLocalDate, Comparator.nullsLast(Comparator.reverseOrder())));

        return list;
    }

    private BuiltMilestone builtMilestone(
        String id,
        String title,
        String description,
        String category,
        LocalDate unlockedLocalDate,
        String unlockedContext,
        int currentProgress,
        int targetValue,
        String unit
    ) {
        boolean unlocked = unlockedLocalDate != null;
        return new BuiltMilestone(
            new MilestoneItem(
                id,
                title,
                description,
                category,
                unlocked,
                unlocked ? unlockedLocalDate.format(DISPLAY_DATE) : null,
                unlocked ? unlockedContext : null,
                unlocked ? targetValue : currentProgress,
                targetValue,
                unit
            ),
            unlockedLocalDate
        );
    }

    private List<MonthlyAchievementStat> buildMonthlySummary(List<BuiltMilestone> builtMilestones, LocalDate today) {
        YearMonth currentMonth = YearMonth.from(today);
        YearMonth defaultStart = currentMonth.minusMonths(4);
        YearMonth earliestUnlocked = builtMilestones.stream()
            .map(BuiltMilestone::unlockedLocalDate)
            .filter(Objects::nonNull)
            .map(YearMonth::from)
            .min(YearMonth::compareTo)
            .orElse(defaultStart);
        YearMonth minAllowed = currentMonth.minusMonths(11);
        YearMonth startMonth = earliestUnlocked.isBefore(defaultStart)
            ? (earliestUnlocked.isBefore(minAllowed) ? minAllowed : earliestUnlocked)
            : defaultStart;

        Map<YearMonth, Integer> counts = new LinkedHashMap<>();
        for (YearMonth m = startMonth; !m.isAfter(currentMonth); m = m.plusMonths(1)) {
            counts.put(m, 0);
        }
        for (var built : builtMilestones) {
            if (built.unlockedLocalDate() != null) {
                YearMonth ym = YearMonth.from(built.unlockedLocalDate());
                if (counts.containsKey(ym)) {
                    counts.merge(ym, 1, Integer::sum);
                }
            }
        }
        return counts.entrySet().stream()
            .map(entry -> new MonthlyAchievementStat(entry.getKey().format(DISPLAY_MONTH), entry.getValue()))
            .toList();
    }

    private static LocalDate toReportDate(LocalDateTime timestamp, ZoneId reportZone) {
        return timestamp.atZone(ZoneId.systemDefault()).withZoneSameInstant(reportZone).toLocalDate();
    }

    private static String formatDuration(long seconds) {
        long totalMinutes = Math.max(0L, Math.round(seconds / 60.0));
        return String.format("%dh %02dm", totalMinutes / 60, totalMinutes % 60);
    }

    private static String formatScore(BigDecimal value) {
        return value.stripTrailingZeros().scale() <= 0
            ? value.setScale(0, RoundingMode.HALF_UP).toPlainString()
            : value.setScale(1, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString();
    }
}
