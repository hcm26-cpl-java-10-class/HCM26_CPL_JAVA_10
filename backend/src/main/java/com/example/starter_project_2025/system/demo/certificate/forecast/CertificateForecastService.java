package com.example.starter_project_2025.system.demo.certificate.forecast;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.certificate.CertificateRepository;
import com.example.starter_project_2025.system.demo.certificate.ai.CertificateForecastAiService;
import com.example.starter_project_2025.system.demo.certificate.forecast.CertificateForecastDTO.*;
import com.example.starter_project_2025.system.demo.certificate.prediction.CertificatePredictionEngine;
import com.example.starter_project_2025.system.demo.certificate.prediction.LearnerSignalSnapshot;
import com.example.starter_project_2025.system.demo.certificate.prediction.LearnerSignalSnapshot.ExamSignal;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionResult;
import com.example.starter_project_2025.system.demo.certificate.prediction.PredictionRiskLevel;
import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.demo.course.CourseAssessmentService;
import com.example.starter_project_2025.system.demo.course.CourseGradeItemDTO;
import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollment;
import com.example.starter_project_2025.system.demo.report.CourseReportRepository;
import com.example.starter_project_2025.system.demo.student_score.StudentScore;
import com.example.starter_project_2025.system.demo.student_score.StudentScoreRepository;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class CertificateForecastService {

    private static final int DEFAULT_HORIZON_DAYS = 30;
    private static final int ACTUAL_HISTORY_DAYS = 7;
    private static final Set<Integer> ALLOWED_HORIZONS = Set.of(7, 14, 30);
    private static final DateTimeFormatter LABEL_FORMATTER = DateTimeFormatter.ofPattern("MM-dd");

    private final CertificatePredictionHistoryRepository historyRepository;
    private final CertificateRepository certificateRepository;
    private final CourseReportRepository courseReportRepository;
    private final CourseAssessmentService courseAssessmentService;
    private final StudentScoreRepository studentScoreRepository;
    private final CertificatePredictionEngine predictionEngine;
    private final CertificateForecastAiService aiService;
    private final NotificationService notificationService;
    private final ObjectMapper objectMapper;

    // =========================================================================
    // 1. Forecast Overview + Issuance Chart
    // =========================================================================

    @Transactional(readOnly = true)
    public ForecastOverviewResponse getOverview(Long courseId, Integer requestedHorizonDays) {
        int horizonDays = normalizeHorizon(requestedHorizonDays);
        List<Course> accessibleCourses = resolveAccessibleCourses();
        if (accessibleCourses.isEmpty()) {
            return emptyOverview(horizonDays, courseId);
        }

        List<Course> scopedCourses = filterByRequestedCourse(accessibleCourses, courseId);
        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();

        // Compute course options across all accessible courses (for dropdown filter)
        List<EvaluatedEnrollment> allAccessible = evaluateCourses(accessibleCourses, today, now);
        Map<Long, Long> activeCountByCourse = allAccessible.stream()
                .collect(Collectors.groupingBy(e -> e.snapshot().courseId(), Collectors.counting()));

        List<CourseFilterOption> courseOptions = accessibleCourses.stream()
                .map(c -> new CourseFilterOption(c.getId(), c.getName(), activeCountByCourse.getOrDefault(c.getId(), 0L)))
                .sorted(Comparator.comparingLong(CourseFilterOption::activeEnrollments).reversed()
                        .thenComparing(CourseFilterOption::courseName, String.CASE_INSENSITIVE_ORDER))
                .toList();

        List<EvaluatedEnrollment> scoped = courseId == null
                ? allAccessible
                : allAccessible.stream().filter(e -> Objects.equals(e.snapshot().courseId(), courseId)).toList();

        long activeEnrollments = scoped.size();
        long highRisk = scoped.stream().filter(e -> e.prediction().riskLevel() == PredictionRiskLevel.HIGH).count();
        long mediumRisk = scoped.stream().filter(e -> e.prediction().riskLevel() == PredictionRiskLevel.MEDIUM).count();
        long lowRisk = scoped.stream().filter(e -> e.prediction().riskLevel() == PredictionRiskLevel.LOW).count();
        long atRisk = highRisk + mediumRisk;

        List<EvaluatedEnrollment> withSufficientData = scoped.stream()
                .filter(e -> e.prediction().sufficientData())
                .toList();
        boolean sufficientData = !withSufficientData.isEmpty();

        Double avgCompletion = activeEnrollments == 0
                ? null
                : round1(scoped.stream().mapToDouble(e -> e.prediction().completionProbability()).average().orElse(0.0));
        Double avgCertificate = activeEnrollments == 0
                ? null
                : round1(scoped.stream().mapToDouble(e -> e.prediction().certificateProbability()).average().orElse(0.0));

        LocalDate horizonEnd = today.plusDays(horizonDays);

        // Expected certificates within horizon: count likely earners & weighted sum
        Map<LocalDate, Integer> predictedByDate = new HashMap<>();
        long expectedCount = 0;
        double expectedWeighted = 0.0;

        for (EvaluatedEnrollment item : scoped) {
            PredictionResult p = item.prediction();
            LocalDate predictedDate = p.predictedCompletionDate();
            if (predictedDate != null && !predictedDate.isBefore(today) && !predictedDate.isAfter(horizonEnd)) {
                double weight = p.certificateProbability() / 100.0;
                expectedWeighted += weight;
                if (p.certificateProbability() >= 50.0) {
                    expectedCount++;
                    predictedByDate.merge(predictedDate, 1, Integer::sum);
                }
            }
        }

        // Actual issued certificates over last 7 days (clear visual contrast: ACTUAL vs PREDICTED)
        Set<Long> scopedCourseIds = scopedCourses.stream().map(Course::getId).collect(Collectors.toSet());
        LocalDate historyStart = today.minusDays(ACTUAL_HISTORY_DAYS - 1L);
        Map<LocalDate, Integer> actualByDate = new HashMap<>();
        if (!scopedCourseIds.isEmpty()) {
            for (Object[] row : certificateRepository.countIssuedByDateAndCourseIds(scopedCourseIds, historyStart, today)) {
                LocalDate date = toLocalDate(row[0]);
                int count = ((Number) row[1]).intValue();
                if (date != null) {
                    actualByDate.put(date, count);
                }
            }
        }

        List<IssuanceForecastPoint> series = new ArrayList<>();
        for (int i = ACTUAL_HISTORY_DAYS - 1; i >= 1; i--) {
            LocalDate d = today.minusDays(i);
            series.add(new IssuanceForecastPoint(
                    d,
                    d.format(LABEL_FORMATTER),
                    "ACTUAL",
                    actualByDate.getOrDefault(d, 0),
                    null,
                    null
            ));
        }

        int cumulative = 0;
        for (int i = 0; i <= horizonDays; i++) {
            LocalDate d = today.plusDays(i);
            int predictedForDay = predictedByDate.getOrDefault(d, 0);
            cumulative += predictedForDay;
            Integer actualForToday = i == 0 ? actualByDate.getOrDefault(d, 0) : null;
            series.add(new IssuanceForecastPoint(
                    d,
                    d.format(LABEL_FORMATTER),
                    i == 0 ? "TODAY" : "PREDICTED",
                    actualForToday,
                    predictedForDay,
                    cumulative
            ));
        }

        return new ForecastOverviewResponse(
                horizonDays,
                courseId,
                expectedCount,
                round1(expectedWeighted),
                atRisk,
                highRisk,
                mediumRisk,
                lowRisk,
                avgCompletion,
                avgCertificate,
                activeEnrollments,
                sufficientData,
                predictionEngine.modelVersion(),
                now,
                List.copyOf(series),
                courseOptions
        );
    }

    // =========================================================================
    // 2. Learner Predictions List (Search, Filter, Sort, Pagination)
    // =========================================================================

    @Transactional(readOnly = true)
    public LearnerPredictionPageResponse getLearnerPredictions(
            Long courseId,
            String search,
            PredictionRiskLevel riskLevel,
            String sortBy,
            String sortDir,
            int page,
            int size
    ) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);

        List<Course> accessibleCourses = resolveAccessibleCourses();
        if (accessibleCourses.isEmpty()) {
            return new LearnerPredictionPageResponse(
                    List.of(), safePage, safeSize, 0, 0,
                    new RiskSummary(0, 0, 0, 0),
                    predictionEngine.modelVersion()
            );
        }

        List<Course> scopedCourses = filterByRequestedCourse(accessibleCourses, courseId);
        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();

        List<EvaluatedEnrollment> evaluated = evaluateCourses(scopedCourses, today, now);

        // Search filter (student name, email, course name, department)
        if (search != null && !search.isBlank()) {
            String needle = search.trim().toLowerCase(Locale.ROOT);
            evaluated = evaluated.stream()
                    .filter(e -> containsIgnoreCase(e.snapshot().studentName(), needle)
                            || containsIgnoreCase(e.snapshot().studentEmail(), needle)
                            || containsIgnoreCase(e.snapshot().courseName(), needle)
                            || containsIgnoreCase(e.snapshot().departmentName(), needle))
                    .toList();
        }

        RiskSummary riskSummary = new RiskSummary(
                evaluated.size(),
                evaluated.stream().filter(e -> e.prediction().riskLevel() == PredictionRiskLevel.HIGH).count(),
                evaluated.stream().filter(e -> e.prediction().riskLevel() == PredictionRiskLevel.MEDIUM).count(),
                evaluated.stream().filter(e -> e.prediction().riskLevel() == PredictionRiskLevel.LOW).count()
        );

        if (riskLevel != null) {
            evaluated = evaluated.stream()
                    .filter(e -> e.prediction().riskLevel() == riskLevel)
                    .toList();
        }

        Comparator<EvaluatedEnrollment> comparator = buildComparator(sortBy, sortDir);
        List<LearnerPredictionItem> sorted = evaluated.stream()
                .sorted(comparator)
                .map(e -> toListItem(e, now))
                .toList();

        long totalElements = sorted.size();
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);
        int fromIndex = Math.min(safePage * safeSize, sorted.size());
        int toIndex = Math.min(fromIndex + safeSize, sorted.size());
        List<LearnerPredictionItem> pageItems = sorted.subList(fromIndex, toIndex);

        return new LearnerPredictionPageResponse(
                List.copyOf(pageItems),
                safePage,
                safeSize,
                totalElements,
                totalPages,
                riskSummary,
                predictionEngine.modelVersion()
        );
    }

    // =========================================================================
    // 3. Learner Prediction Detail & History
    // =========================================================================

    @Transactional(readOnly = true)
    public LearnerPredictionDetailResponse getLearnerDetail(Long enrollmentId) {
        EvaluatedEnrollment evaluated = loadAndEvaluateSingleEnrollment(enrollmentId);
        List<PredictionHistoryPoint> history = getLearnerHistory(enrollmentId);
        LearnerSignalSnapshot s = evaluated.snapshot();
        PredictionResult p = evaluated.prediction();

        List<ExamScoreItem> examItems = s.examSignals().stream()
                .map(e -> new ExamScoreItem(e.category(), e.examId(), e.title(), e.weightPercent(), e.score()))
                .toList();

        return new LearnerPredictionDetailResponse(
                s.enrollmentId(),
                s.userId(),
                s.studentName(),
                s.studentEmail(),
                s.departmentName(),
                s.courseId(),
                s.courseName(),
                s.enrolledAt(),
                s.progressPercent(),
                s.completedLessons(),
                s.totalActiveLessons(),
                Math.max(0, s.totalActiveLessons() - s.completedLessons()),
                s.totalStudySeconds(),
                round2(s.totalStudySeconds() / 3600.0),
                s.lastActivityAt(),
                s.daysSinceLastActivity(),
                s.assessmentStatus(),
                s.overallExamScore(),
                s.assessmentPlanReady(),
                examItems,
                p.completionProbability(),
                p.certificateProbability(),
                p.riskLevel(),
                p.predictedCompletionDate(),
                p.confidenceLevel(),
                p.sufficientData(),
                p.modelVersion(),
                p.factors(),
                history,
                LocalDateTime.now()
        );
    }

    @Transactional(readOnly = true)
    public List<PredictionHistoryPoint> getLearnerHistory(Long enrollmentId) {
        CourseEnrollment enrollment = requireAccessibleEnrollment(enrollmentId);
        return historyRepository
                .findTop14ByEnrollment_IdOrderBySnapshotDateDescPredictedAtDesc(enrollment.getId())
                .stream()
                .map(h -> new PredictionHistoryPoint(
                        h.getId(),
                        h.getSnapshotDate(),
                        h.getCompletionProbability(),
                        h.getCertificateProbability(),
                        h.getRiskLevel(),
                        h.getPredictedCompletionDate(),
                        h.getModelVersion(),
                        h.getPredictedAt()
                ))
                .toList();
    }

    // =========================================================================
    // 4. Refresh & Persist Daily Prediction Snapshots
    // =========================================================================

    @Transactional
    public RefreshForecastResponse refreshPredictions(Long courseId) {
        List<Course> accessibleCourses = resolveAccessibleCourses();
        if (accessibleCourses.isEmpty()) {
            return new RefreshForecastResponse(0, 0, predictionEngine.modelVersion(), LocalDateTime.now());
        }
        List<Course> scopedCourses = filterByRequestedCourse(accessibleCourses, courseId);
        return persistSnapshotsForCourses(scopedCourses);
    }

    /**
     * System-level scheduled snapshot refresh across all courses (no user SecurityContext required).
     */
    @Transactional
    public RefreshForecastResponse refreshAllCoursesScheduled() {
        List<Course> allCourses = courseReportRepository.findAllCoursesWithMeta();
        if (allCourses.isEmpty()) {
            return new RefreshForecastResponse(0, 0, predictionEngine.modelVersion(), LocalDateTime.now());
        }
        return persistSnapshotsForCourses(allCourses);
    }

    private RefreshForecastResponse persistSnapshotsForCourses(List<Course> scopedCourses) {
        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();

        List<EvaluatedEnrollment> evaluated = evaluateCourses(scopedCourses, today, now);
        if (evaluated.isEmpty()) {
            return new RefreshForecastResponse(0, 0, predictionEngine.modelVersion(), now);
        }

        List<Long> enrollmentIds = evaluated.stream()
                .map(e -> e.enrollment().getId())
                .toList();

        Map<Long, CertificatePredictionHistory> existingByEnrollment = historyRepository
                .findAllByEnrollmentIdsAndDateAndModel(enrollmentIds, today, predictionEngine.modelVersion())
                .stream()
                .collect(Collectors.toMap(h -> h.getEnrollment().getId(), h -> h, (a, b) -> a));

        List<CertificatePredictionHistory> toSave = new ArrayList<>();
        for (EvaluatedEnrollment item : evaluated) {
            PredictionResult p = item.prediction();
            CourseEnrollment enrollment = item.enrollment();
            CertificatePredictionHistory record = existingByEnrollment.getOrDefault(
                    enrollment.getId(),
                    CertificatePredictionHistory.builder()
                            .enrollment(enrollment)
                            .userId(enrollment.getUser().getId())
                            .courseId(enrollment.getCourse().getId())
                            .snapshotDate(today)
                            .modelVersion(p.modelVersion())
                            .build()
            );

            record.setCompletionProbability(p.completionProbability());
            record.setCertificateProbability(p.certificateProbability());
            record.setRiskLevel(p.riskLevel());
            record.setPredictedCompletionDate(p.predictedCompletionDate());
            record.setPredictionHorizonDays(DEFAULT_HORIZON_DAYS);
            record.setPredictionFactors(serializeFactors(p));
            record.setPredictedAt(now);
            toSave.add(record);
        }

        historyRepository.saveAll(toSave);
        return new RefreshForecastResponse(evaluated.size(), toSave.size(), predictionEngine.modelVersion(), now);
    }

    // =========================================================================
    // 5. AI Explanation & Actionable Recommendations
    // =========================================================================

    @Transactional(readOnly = true)
    public AiInsightResponse getAiInsight(Long enrollmentId) {
        EvaluatedEnrollment evaluated = loadAndEvaluateSingleEnrollment(enrollmentId);
        return aiService.explain(evaluated.snapshot(), evaluated.prediction());
    }

    // =========================================================================
    // 6. Send In-App Support Reminder (reuses existing NotificationService)
    // =========================================================================

    @Transactional
    public ReminderResponse sendLearnerReminder(Long enrollmentId, String customMessage) {
        EvaluatedEnrollment evaluated = loadAndEvaluateSingleEnrollment(enrollmentId);
        LearnerSignalSnapshot s = evaluated.snapshot();
        int remaining = Math.max(0, s.totalActiveLessons() - s.completedLessons());

        String body = (customMessage != null && !customMessage.isBlank())
                ? customMessage.trim()
                : String.format(
                "Friendly reminder: you are at %.0f%% progress in %s (%d active lesson(s) remaining). Continue learning to reach your certificate goal!",
                s.progressPercent(), s.courseName(), remaining
        );

        String title = "Course Progress Reminder: " + s.courseName();
        String eventKey = "certificate-forecast-reminder:" + enrollmentId + ":" + LocalDate.now();
        String targetUrl = "/courses/" + s.courseId() + "/learn";

        notificationService.createOnce(s.userId(), eventKey, title, body, targetUrl);

        return new ReminderResponse(
                s.enrollmentId(),
                s.userId(),
                s.studentName(),
                s.courseName(),
                true,
                body,
                LocalDateTime.now()
        );
    }

    @Transactional
    public BulkReminderResponse sendBulkReminders(BulkReminderRequest request) {
        List<Course> accessibleCourses = resolveAccessibleCourses();
        if (accessibleCourses.isEmpty()) {
            return new BulkReminderResponse(0, 0, LocalDateTime.now());
        }
        Long courseId = request != null ? request.courseId() : null;
        PredictionRiskLevel targetRisk = request != null && request.riskLevel() != null
                ? request.riskLevel()
                : PredictionRiskLevel.HIGH;
        Set<Long> explicitIds = request != null && request.enrollmentIds() != null && !request.enrollmentIds().isEmpty()
                ? new HashSet<>(request.enrollmentIds())
                : null;
        String customMessage = request != null ? request.message() : null;

        List<Course> scopedCourses = filterByRequestedCourse(accessibleCourses, courseId);
        List<EvaluatedEnrollment> evaluated = evaluateCourses(scopedCourses, LocalDate.now(), LocalDateTime.now());

        List<EvaluatedEnrollment> targets = evaluated.stream()
                .filter(e -> explicitIds != null
                        ? explicitIds.contains(e.snapshot().enrollmentId())
                        : e.prediction().riskLevel() == targetRisk)
                .toList();

        int sent = 0;
        LocalDate today = LocalDate.now();
        for (EvaluatedEnrollment item : targets) {
            LearnerSignalSnapshot s = item.snapshot();
            int remaining = Math.max(0, s.totalActiveLessons() - s.completedLessons());
            String body = (customMessage != null && !customMessage.isBlank())
                    ? customMessage.trim()
                    : String.format(
                    "Friendly reminder: you are at %.0f%% progress in %s (%d active lesson(s) remaining). Continue learning to unlock your certificate!",
                    s.progressPercent(), s.courseName(), remaining
            );
            String title = "Course Progress Reminder: " + s.courseName();
            String eventKey = "certificate-forecast-reminder:" + s.enrollmentId() + ":" + today;
            String targetUrl = "/courses/" + s.courseId() + "/learn";
            notificationService.createOnce(s.userId(), eventKey, title, body, targetUrl);
            sent++;
        }

        return new BulkReminderResponse(targets.size(), sent, LocalDateTime.now());
    }

    @Transactional(readOnly = true)
    public byte[] exportLearnersCsv(
            Long courseId,
            String search,
            PredictionRiskLevel riskLevel,
            String sortBy,
            String sortDir
    ) {
        LearnerPredictionPageResponse page = getLearnerPredictions(
                courseId, search, riskLevel, sortBy, sortDir, 0, 10_000
        );
        StringBuilder csv = new StringBuilder();
        // UTF-8 BOM for clean Vietnamese rendering in Excel
        csv.append('\uFEFF');
        csv.append("Student Name,Email,Department,Course,Progress %,Completed Lessons,Total Lessons,Exam Status,Exam Score,Last Activity,Days Inactive,Completion Prob %,Certificate Prob %,Risk Level,Predicted Completion Date\n");

        for (LearnerPredictionItem item : page.items()) {
            csv.append(csvEscape(item.studentName())).append(',')
                    .append(csvEscape(item.studentEmail())).append(',')
                    .append(csvEscape(item.departmentName())).append(',')
                    .append(csvEscape(item.courseName())).append(',')
                    .append(item.progressPercent()).append(',')
                    .append(item.completedLessons()).append(',')
                    .append(item.totalLessons()).append(',')
                    .append(csvEscape(item.examStatus())).append(',')
                    .append(item.examScore() != null ? item.examScore() : "").append(',')
                    .append(item.lastActivityAt() != null ? item.lastActivityAt().toLocalDate() : "").append(',')
                    .append(item.daysSinceLastActivity() != null ? item.daysSinceLastActivity() : "").append(',')
                    .append(item.completionProbability()).append(',')
                    .append(item.certificateProbability()).append(',')
                    .append(item.riskLevel().name()).append(',')
                    .append(item.predictedCompletionDate() != null ? item.predictedCompletionDate() : "")
                    .append('\n');
        }
        return csv.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }

    private static String csvEscape(String value) {
        if (value == null) return "";
        String cleaned = value.replace("\"", "\"\"");
        if (cleaned.contains(",") || cleaned.contains("\"") || cleaned.contains("\n") || cleaned.contains("\r")) {
            return "\"" + cleaned + "\"";
        }
        return cleaned;
    }

    // =========================================================================
    // Internal signal extraction & authorization helpers
    // =========================================================================

    private EvaluatedEnrollment loadAndEvaluateSingleEnrollment(Long enrollmentId) {
        CourseEnrollment enrollment = requireAccessibleEnrollment(enrollmentId);
        LocalDate today = LocalDate.now();
        LocalDateTime now = LocalDateTime.now();

        Long courseId = enrollment.getCourse().getId();
        Map<Long, LessonCourseStats> lessonStats = loadLessonStats(List.of(courseId));
        Map<Long, ProgressAggregate> progressMap = loadProgressAggregates(List.of(enrollment.getId()), now);
        Map<Long, Boolean> planReadyMap = Map.of(courseId, courseAssessmentService.plan(courseId).ready());

        LearnerSignalSnapshot snapshot = buildSnapshot(enrollment, lessonStats, progressMap, planReadyMap, now);
        PredictionResult prediction = predictionEngine.predict(snapshot, today);
        return new EvaluatedEnrollment(enrollment, snapshot, prediction);
    }

    private List<EvaluatedEnrollment> evaluateCourses(List<Course> courses, LocalDate today, LocalDateTime now) {
        if (courses.isEmpty()) {
            return List.of();
        }
        List<Long> courseIds = courses.stream().map(Course::getId).toList();
        List<CourseEnrollment> activeEnrollments = historyRepository.findActiveEnrollmentsForCourses(courseIds);
        if (activeEnrollments.isEmpty()) {
            return List.of();
        }

        // Exclude learners who already hold a certificate for that course
        Set<String> certifiedPairs = new HashSet<>();
        for (Object[] pair : certificateRepository.findUserCoursePairsByCourseIds(courseIds)) {
            certifiedPairs.add(pair[0] + ":" + pair[1]);
        }

        List<CourseEnrollment> uncertified = activeEnrollments.stream()
                .filter(e -> !certifiedPairs.contains(e.getUser().getId() + ":" + e.getCourse().getId()))
                .toList();

        if (uncertified.isEmpty()) {
            return List.of();
        }

        Set<Long> activeCourseIds = uncertified.stream()
                .map(e -> e.getCourse().getId())
                .collect(Collectors.toSet());
        List<Long> enrollmentIds = uncertified.stream().map(CourseEnrollment::getId).toList();

        Map<Long, LessonCourseStats> lessonStats = loadLessonStats(activeCourseIds);
        Map<Long, ProgressAggregate> progressMap = loadProgressAggregates(enrollmentIds, now);
        Map<Long, Boolean> planReadyMap = new HashMap<>();
        for (Long cid : activeCourseIds) {
            planReadyMap.put(cid, courseAssessmentService.plan(cid).ready());
        }

        List<EvaluatedEnrollment> results = new ArrayList<>(uncertified.size());
        for (CourseEnrollment enrollment : uncertified) {
            LearnerSignalSnapshot snapshot = buildSnapshot(enrollment, lessonStats, progressMap, planReadyMap, now);
            PredictionResult prediction = predictionEngine.predict(snapshot, today);
            results.add(new EvaluatedEnrollment(enrollment, snapshot, prediction));
        }
        return results;
    }

    private LearnerSignalSnapshot buildSnapshot(
            CourseEnrollment enrollment,
            Map<Long, LessonCourseStats> lessonStatsMap,
            Map<Long, ProgressAggregate> progressMap,
            Map<Long, Boolean> planReadyMap,
            LocalDateTime now
    ) {
        User user = enrollment.getUser();
        Course course = enrollment.getCourse();
        LessonCourseStats stats = lessonStatsMap.getOrDefault(course.getId(), new LessonCourseStats(0, 0L));
        ProgressAggregate prog = progressMap.getOrDefault(enrollment.getId(), ProgressAggregate.empty());

        int totalLessons = stats.activeLessons();
        int completedLessons = Math.min(prog.completedLessons(), totalLessons);
        double progressPercent = totalLessons == 0 ? 0.0 : round1(completedLessons * 100.0 / totalLessons);

        LocalDateTime lastActivity = latestOf(enrollment.getLastAccessedAt(), prog.latestActivityAt());
        Long daysSinceLastActivity = lastActivity == null
                ? null
                : Math.max(0L, ChronoUnit.DAYS.between(lastActivity.toLocalDate(), now.toLocalDate()));

        LocalDateTime enrolledAt = enrollment.getCreatedAt() != null ? enrollment.getCreatedAt() : now;
        long daysSinceEnrollment = Math.max(0L, ChronoUnit.DAYS.between(enrolledAt.toLocalDate(), now.toLocalDate()));

        String departmentName = resolveDepartmentName(enrollment);

        // Course assessments via authoritative CourseAssessmentService
        CourseAssessmentService.Grade grade = courseAssessmentService.grade(course.getId(), user.getId());
        boolean planReady = Boolean.TRUE.equals(planReadyMap.getOrDefault(course.getId(), true));

        List<ExamSignal> examSignals = new ArrayList<>();
        int totalExams = 0;
        int gradedExams = 0;
        BigDecimal scoreSum = BigDecimal.ZERO;

        if (grade.items() != null) {
            for (CourseGradeItemDTO item : grade.items()) {
                examSignals.add(new ExamSignal(
                        item.gradeCategory(),
                        item.examId(),
                        item.gradeItem(),
                        item.gradeWeight(),
                        item.value()
                ));
                if (item.gradeWeight() != null && item.gradeWeight().signum() > 0) {
                    totalExams++;
                    if (item.value() != null) {
                        gradedExams++;
                        scoreSum = scoreSum.add(item.value());
                    }
                }
            }
        }
        BigDecimal avgGradedScore = gradedExams > 0
                ? scoreSum.divide(BigDecimal.valueOf(gradedExams), 2, RoundingMode.HALF_UP)
                : null;

        BigDecimal externalAvg = loadReleasedStudentScoreAvg(user.getEmail());

        return new LearnerSignalSnapshot(
                enrollment.getId(),
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                departmentName,
                course.getId(),
                course.getName(),
                enrolledAt,
                lastActivity,
                daysSinceLastActivity,
                daysSinceEnrollment,
                completedLessons,
                totalLessons,
                progressPercent,
                prog.completedLast7Days(),
                prog.completedLast14Days(),
                prog.totalStudySeconds(),
                stats.totalDurationMinutes(),
                grade.status(),
                planReady,
                grade.overallScore(),
                gradedExams,
                totalExams,
                avgGradedScore,
                List.copyOf(examSignals),
                externalAvg
        );
    }

    private BigDecimal loadReleasedStudentScoreAvg(String email) {
        if (email == null || email.isBlank()) {
            return null;
        }
        List<StudentScore> released = studentScoreRepository.findByStudentEmailIgnoreCaseAndStatusIn(
                email,
                List.of(StudentScore.Status.RELEASED, StudentScore.Status.ADJUSTED)
        );
        List<BigDecimal> scores = released.stream()
                .map(StudentScore::getOverallScore)
                .filter(Objects::nonNull)
                .toList();
        if (scores.isEmpty()) {
            return null;
        }
        BigDecimal sum = scores.stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        return sum.divide(BigDecimal.valueOf(scores.size()), 2, RoundingMode.HALF_UP);
    }

    private Map<Long, LessonCourseStats> loadLessonStats(Collection<Long> courseIds) {
        Map<Long, LessonCourseStats> map = new HashMap<>();
        if (courseIds.isEmpty()) {
            return map;
        }
        for (Object[] row : historyRepository.findActiveLessonStatsByCourseIds(courseIds)) {
            Long cid = ((Number) row[0]).longValue();
            int count = ((Number) row[1]).intValue();
            long duration = row[2] == null ? 0L : ((Number) row[2]).longValue();
            map.put(cid, new LessonCourseStats(count, duration));
        }
        return map;
    }

    private Map<Long, ProgressAggregate> loadProgressAggregates(Collection<Long> enrollmentIds, LocalDateTime now) {
        Map<Long, MutableProgress> map = new HashMap<>();
        if (enrollmentIds.isEmpty()) {
            return Map.of();
        }
        LocalDateTime cutoff7d = now.minusDays(7);
        LocalDateTime cutoff14d = now.minusDays(14);

        for (Object[] row : historyRepository.findActiveLessonProgressByEnrollmentIds(enrollmentIds)) {
            Long eid = ((Number) row[0]).longValue();
            boolean completed = Boolean.TRUE.equals(row[1]);
            LocalDateTime completedAt = (LocalDateTime) row[2];
            LocalDateTime lastAccessedAt = (LocalDateTime) row[3];
            long studySeconds = row[4] == null ? 0L : ((Number) row[4]).longValue();

            MutableProgress agg = map.computeIfAbsent(eid, k -> new MutableProgress());
            if (completed) {
                agg.completedLessons++;
                if (completedAt != null) {
                    if (!completedAt.isBefore(cutoff7d)) {
                        agg.completed7d++;
                    }
                    if (!completedAt.isBefore(cutoff14d)) {
                        agg.completed14d++;
                    }
                }
            }
            agg.totalStudySeconds += Math.max(0L, studySeconds);
            agg.latestActivityAt = latestOf(agg.latestActivityAt, latestOf(completedAt, lastAccessedAt));
        }

        Map<Long, ProgressAggregate> immutable = new HashMap<>(map.size());
        map.forEach((k, v) -> immutable.put(k, new ProgressAggregate(
                v.completedLessons, v.completed7d, v.completed14d, v.totalStudySeconds, v.latestActivityAt
        )));
        return immutable;
    }

    private List<Course> resolveAccessibleCourses() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return List.of();
        }
        if (isFullAccessStaff(auth)) {
            return courseReportRepository.findAllCoursesWithMeta();
        }
        if (auth.getPrincipal() instanceof UserPrincipal principal) {
            User user = principal.getUser();
            String fullName = user.getFullName() != null && !user.getFullName().isBlank()
                    ? user.getFullName().trim() : "___NON_EXISTING___";
            String email = user.getEmail() != null && !user.getEmail().isBlank()
                    ? user.getEmail().trim() : "___NON_EXISTING___";
            return courseReportRepository.findCoursesByTeacher(user.getId(), fullName, email);
        }
        return List.of();
    }

    private List<Course> filterByRequestedCourse(List<Course> accessibleCourses, Long courseId) {
        if (courseId == null) {
            return accessibleCourses;
        }
        List<Course> filtered = accessibleCourses.stream()
                .filter(c -> Objects.equals(c.getId(), courseId))
                .toList();
        if (filtered.isEmpty()) {
            throw new AccessDeniedException("You do not have access to forecast data for this course");
        }
        return filtered;
    }

    private CourseEnrollment requireAccessibleEnrollment(Long enrollmentId) {
        CourseEnrollment enrollment = historyRepository.findEnrollmentWithMeta(enrollmentId)
                .orElseThrow(() -> new ResourceNotFoundException("Enrollment not found: " + enrollmentId));

        List<Course> accessible = resolveAccessibleCourses();
        boolean allowed = accessible.stream()
                .anyMatch(c -> Objects.equals(c.getId(), enrollment.getCourse().getId()));
        if (!allowed) {
            throw new AccessDeniedException("You do not have access to this learner's prediction data");
        }
        return enrollment;
    }

    private static boolean isFullAccessStaff(Authentication auth) {
        return auth.getAuthorities().stream()
                .anyMatch(a -> {
                    String name = a.getAuthority();
                    return "ROLE_ADMIN".equals(name)
                            || "ADMIN".equals(name)
                            || "ROLE_CLASS_ADMIN".equals(name)
                            || "ROLE_PROGRAM_MANAGER".equals(name)
                            || "CERTIFICATE_UPDATE".equals(name);
                });
    }

    private static String resolveDepartmentName(CourseEnrollment enrollment) {
        if (enrollment.getDepartment() != null && enrollment.getDepartment().getName() != null) {
            return enrollment.getDepartment().getName();
        }
        User user = enrollment.getUser();
        if (user == null || user.getDepartments() == null) {
            return null;
        }
        return user.getDepartments().stream()
                .filter(Objects::nonNull)
                .map(Department::getName)
                .filter(Objects::nonNull)
                .sorted()
                .findFirst()
                .orElse(null);
    }

    private static Comparator<EvaluatedEnrollment> buildComparator(String sortBy, String sortDir) {
        boolean asc = "asc".equalsIgnoreCase(sortDir);
        String key = sortBy == null ? "risk" : sortBy.trim().toLowerCase(Locale.ROOT);

        Comparator<EvaluatedEnrollment> base = switch (key) {
            case "completion", "completionprobability" -> Comparator
                    .comparingDouble((EvaluatedEnrollment e) -> e.prediction().completionProbability());
            case "certificate", "certificateprobability" -> Comparator
                    .comparingDouble((EvaluatedEnrollment e) -> e.prediction().certificateProbability());
            case "progress", "progresspercent" -> Comparator
                    .comparingDouble((EvaluatedEnrollment e) -> e.snapshot().progressPercent());
            case "inactivity", "lastactivity" -> Comparator
                    .comparingLong((EvaluatedEnrollment e) -> e.snapshot().daysSinceLastActivity() == null
                            ? Long.MAX_VALUE : e.snapshot().daysSinceLastActivity());
            case "student", "studentname" -> Comparator
                    .comparing((EvaluatedEnrollment e) -> e.snapshot().studentName() == null ? "" : e.snapshot().studentName(),
                            String.CASE_INSENSITIVE_ORDER);
            default -> Comparator
                    .comparingInt((EvaluatedEnrollment e) -> e.prediction().riskLevel().severityRank())
                    .thenComparingDouble((EvaluatedEnrollment e) -> -e.prediction().certificateProbability());
        };

        return asc ? base : base.reversed();
    }

    private LearnerPredictionItem toListItem(EvaluatedEnrollment e, LocalDateTime now) {
        LearnerSignalSnapshot s = e.snapshot();
        PredictionResult p = e.prediction();
        BigDecimal displayScore = s.overallExamScore() != null ? s.overallExamScore() : s.averageGradedExamScore();
        return new LearnerPredictionItem(
                s.enrollmentId(),
                s.userId(),
                s.studentName(),
                s.studentEmail(),
                s.departmentName(),
                s.courseId(),
                s.courseName(),
                s.progressPercent(),
                s.completedLessons(),
                s.totalActiveLessons(),
                displayScore,
                s.assessmentStatus(),
                s.lastActivityAt(),
                s.daysSinceLastActivity(),
                p.completionProbability(),
                p.certificateProbability(),
                p.riskLevel(),
                p.predictedCompletionDate(),
                p.confidenceLevel(),
                p.sufficientData(),
                now
        );
    }

    private ForecastOverviewResponse emptyOverview(int horizonDays, Long courseId) {
        return new ForecastOverviewResponse(
                horizonDays, courseId, 0, 0.0, 0, 0, 0, 0,
                null, null, 0, false,
                predictionEngine.modelVersion(),
                LocalDateTime.now(),
                List.of(),
                List.of()
        );
    }

    private String serializeFactors(PredictionResult p) {
        try {
            return objectMapper.writeValueAsString(p.factors());
        } catch (JsonProcessingException ex) {
            log.warn("Failed to serialize prediction factors: {}", ex.getMessage());
            return "[]";
        }
    }

    private static int normalizeHorizon(Integer requested) {
        if (requested == null || !ALLOWED_HORIZONS.contains(requested)) {
            return DEFAULT_HORIZON_DAYS;
        }
        return requested;
    }

    private static LocalDateTime latestOf(LocalDateTime a, LocalDateTime b) {
        if (a == null) return b;
        if (b == null) return a;
        return a.isAfter(b) ? a : b;
    }

    private static LocalDate toLocalDate(Object value) {
        if (value == null) return null;
        if (value instanceof LocalDate ld) return ld;
        if (value instanceof java.sql.Date sd) return sd.toLocalDate();
        return LocalDate.parse(value.toString());
    }

    private static boolean containsIgnoreCase(String value, String needle) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(needle);
    }

    private static double round1(double v) {
        return BigDecimal.valueOf(v).setScale(1, RoundingMode.HALF_UP).doubleValue();
    }

    private static double round2(double v) {
        return BigDecimal.valueOf(v).setScale(2, RoundingMode.HALF_UP).doubleValue();
    }

    private record LessonCourseStats(int activeLessons, long totalDurationMinutes) {}

    private record ProgressAggregate(
            int completedLessons,
            int completedLast7Days,
            int completedLast14Days,
            long totalStudySeconds,
            LocalDateTime latestActivityAt
    ) {
        static ProgressAggregate empty() {
            return new ProgressAggregate(0, 0, 0, 0L, null);
        }
    }

    private static final class MutableProgress {
        int completedLessons;
        int completed7d;
        int completed14d;
        long totalStudySeconds;
        LocalDateTime latestActivityAt;
    }

    private record EvaluatedEnrollment(
            CourseEnrollment enrollment,
            LearnerSignalSnapshot snapshot,
            PredictionResult prediction
    ) {}
}
