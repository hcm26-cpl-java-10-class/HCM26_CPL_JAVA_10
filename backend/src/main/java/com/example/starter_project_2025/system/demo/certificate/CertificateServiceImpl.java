package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.base.crud.CrudAction;
import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.service.BaseCrudServiceImpl;
import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.category.Category;
import com.example.starter_project_2025.system.demo.certificate.CertificateExtrasDTO.StudentCertificateProgressItem;
import com.example.starter_project_2025.system.demo.certificate.CertificateExtrasDTO.SyncEligibleResponse;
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
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttempt;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttemptRepository;
import com.example.starter_project_2025.system.exam.core.domain.Exam;
import com.example.starter_project_2025.system.exam.core.domain.ExamRepository;
import com.example.starter_project_2025.system.exam.gradebook.GradebookPublishedItem;
import com.example.starter_project_2025.system.exam.gradebook.GradebookPublishedItemRepository;
import com.example.starter_project_2025.system.exam.grading.service.ExamScoring;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.*;

@Service
@Transactional
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class CertificateServiceImpl
        extends BaseCrudServiceImpl<Certificate, Long, CertificateDTO, CertificateFilter>
        implements CertificateService {

    CertificateRepository certificateRepository;
    CertificateMapper certificateMapper;
    CourseRepository courseRepository;
    UserRepository userRepository;
    LessonRepository lessonRepository;
    LessonProgressRepository lessonProgressRepository;
    CourseEnrollmentRepository courseEnrollmentRepository;
    CourseAssessmentService assessments;
    CourseCompletionRuleService rules;

    /**
     * Optional injections so existing unit-test constructors remain binary-compatible.
     */
    @NonFinal
    @Autowired(required = false)
    NotificationService notificationService;

    @NonFinal
    @Autowired(required = false)
    ExamRepository examRepository;

    @NonFinal
    @Autowired(required = false)
    ExamAttemptRepository examAttemptRepository;

    @NonFinal
    @Autowired(required = false)
    GradebookPublishedItemRepository gradebookPublishedItemRepository;

    void setAssessmentRepositoriesForTest(
            ExamRepository examRepository,
            ExamAttemptRepository examAttemptRepository,
            GradebookPublishedItemRepository gradebookPublishedItemRepository
    ) {
        this.examRepository = examRepository;
        this.examAttemptRepository = examAttemptRepository;
        this.gradebookPublishedItemRepository = gradebookPublishedItemRepository;
    }

    @Override
    protected BaseCrudRepository<Certificate, Long> getRepository() {
        return certificateRepository;
    }

    @Override
    protected BaseCrudMapper<Certificate, CertificateDTO> getMapper() {
        return certificateMapper;
    }

    @Override
    protected String[] searchableFields() {
        return new String[]{"verificationToken"};
    }

    /**
     * Enforces data isolation: non-staff learners (STUDENT role) may only list their own certificates.
     */
    @Override
    public Page<CertificateDTO> getAll(Pageable pageable, String search, CertificateFilter filter) {
        checkPermission(CrudAction.READ);

        Specification<Certificate> spec = Specification.where(null);

        Long studentScopedUserId = resolveStudentRestrictedUserId();
        if (studentScopedUserId != null) {
            spec = spec.and((root, query, cb) -> cb.equal(root.get("user").get("id"), studentScopedUserId));
        }

        CertificateStatus requestedStatus = filter != null ? filter.getStatus() : null;
        if (filter != null && requestedStatus == CertificateStatus.ACTIVE) {
            filter.setStatus(null);
            spec = spec.and((root, query, cb) -> cb.or(
                    cb.isNull(root.get("status")),
                    cb.equal(root.get("status"), CertificateStatus.ACTIVE)
            ));
        }

        Specification<Certificate> filterSpec = autoSpecBuilder != null ? autoSpecBuilder.build(filter) : null;
        if (filter != null && requestedStatus == CertificateStatus.ACTIVE) {
            filter.setStatus(requestedStatus);
        }
        Specification<Certificate> searchSpec = buildSearchSpec(search);

        if (filterSpec != null) spec = spec.and(filterSpec);
        if (searchSpec != null) spec = spec.and(searchSpec);

        return certificateRepository.findAll(spec, pageable)
                .map(certificateMapper::toResponse);
    }

    /**
     * Enforces data isolation: non-staff learners may only view their own certificate by ID.
     */
    @Override
    public CertificateDTO getById(Long id) {
        checkPermission(CrudAction.READ);

        Certificate certificate = certificateRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Certificate not found"));

        Long studentScopedUserId = resolveStudentRestrictedUserId();
        if (studentScopedUserId != null
                && (certificate.getUser() == null || !studentScopedUserId.equals(certificate.getUser().getId()))) {
            throw new AccessDeniedException("Students can only access their own certificates");
        }

        return certificateMapper.toResponse(certificate);
    }

    @Override
    protected Specification<Certificate> buildSearchSpec(String keyword) {
        if (keyword == null || keyword.isBlank()) {
            return null;
        }
        String trimmed = keyword.trim();
        String likePattern = "%" + trimmed.toLowerCase(Locale.ROOT) + "%";

        return (root, query, cb) -> {
            var userJoin = root.join("user", JoinType.LEFT);
            var courseJoin = root.join("course", JoinType.LEFT);

            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.like(cb.lower(cb.coalesce(userJoin.get("firstName"), "")), likePattern));
            predicates.add(cb.like(cb.lower(cb.coalesce(userJoin.get("lastName"), "")), likePattern));
            predicates.add(cb.like(
                    cb.lower(cb.concat(
                            cb.concat(cb.coalesce(userJoin.get("firstName"), ""), " "),
                            cb.coalesce(userJoin.get("lastName"), "")
                    )),
                    likePattern
            ));
            predicates.add(cb.like(cb.lower(cb.coalesce(userJoin.get("email"), "")), likePattern));
            predicates.add(cb.like(cb.lower(cb.coalesce(userJoin.get("username"), "")), likePattern));
            predicates.add(cb.like(cb.lower(cb.coalesce(courseJoin.get("name"), "")), likePattern));
            predicates.add(cb.like(cb.lower(root.get("verificationToken").as(String.class)), likePattern));

            try {
                UUID parsedToken = UUID.fromString(trimmed);
                predicates.add(cb.equal(root.get("verificationToken"), parsedToken));
            } catch (IllegalArgumentException ignored) {
                // Partial string matching above handles prefixes and fragments.
            }

            if (query != null) {
                query.distinct(true);
            }
            return cb.or(predicates.toArray(new Predicate[0]));
        };
    }

    @Override
    protected void beforeCreate(Certificate certificate, CertificateDTO request, ValidationContext ctx) {
        if (request.getCourseId() == null) {
            throw new IllegalArgumentException("Course is required");
        }

        if (request.getUserId() == null) {
            throw new IllegalArgumentException("User is required");
        }

        Course course = courseRepository.findById(request.getCourseId())
                .orElseThrow(() -> new IllegalArgumentException("Course not found: " + request.getCourseId()));

        User user = userRepository.findById(request.getUserId())
                .orElseThrow(() -> new IllegalArgumentException("User not found"));

        var enrollment = courseEnrollmentRepository.findByUser_IdAndCourse_Id(user.getId(), course.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Student must be enrolled before receiving a certificate"
                ));
        if (!eligible(enrollment)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Complete the course lessons and pass all required course grading checks first"
            );
        }
        certificate.setCourse(course);
        certificate.setUser(user);
        certificate.setStatus(CertificateStatus.ACTIVE);
    }

    @Transactional
    @Override
    public void issueIfCourseCompleted(CourseEnrollment courseEnrollment) {
        Long userId = courseEnrollment.getUser().getId();
        Long courseId = courseEnrollment.getCourse().getId();

        if (!eligible(courseEnrollment)) return;

        if (certificateRepository.existsByUser_IdAndCourse_Id(userId, courseId)) {
            return;
        }

        Certificate certificate = Certificate.builder()
                .user(courseEnrollment.getUser())
                .course(courseEnrollment.getCourse())
                .status(CertificateStatus.ACTIVE)
                .build();

        Certificate saved = certificateRepository.save(certificate);
        notifyCertificateEarned(saved != null ? saved : certificate);
    }

    @Transactional(readOnly = true)
    @Override
    public CertificateVerificationDTO verify(UUID verificationToken) {
        Certificate certificate = certificateRepository
                .findByVerificationToken(verificationToken)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Certificate not found"
                ));

        Course course = certificate.getCourse();
        CertificateStatus effectiveStatus = certificate.effectiveStatus();
        boolean isValid = isCurrentlyValid(certificate);

        List<String> skills = course.getCategories() == null
                ? List.of()
                : course.getCategories().stream()
                .filter(c -> c != null && c.getName() != null && !c.getName().isBlank())
                .map(Category::getName)
                .sorted()
                .toList();

        long totalDurationMinutes = lessonRepository.findByCourseIdOrdered(course.getId()).stream()
                .filter(CourseAssessmentService::activeLesson)
                .mapToLong(l -> l.getDuration() == null ? 0L : l.getDuration())
                .sum();

        return new CertificateVerificationDTO(
                certificate.getVerificationToken(),
                course.getName(),
                certificate.getUser().getFullName(),
                certificate.getIssuedAt(),
                isValid,
                effectiveStatus,
                certificate.credentialCode(),
                course.getInstructor(),
                course.getLevel() != null ? course.getLevel().name() : null,
                skills,
                totalDurationMinutes > 0 ? totalDurationMinutes : null,
                certificate.getRevokedAt(),
                certificate.getRevokedReason()
        );
    }

    @Transactional(readOnly = true)
    @Override
    public List<CertificateDTO> getMyCertificates(Long userId) {
        return certificateRepository.findAllByUser_Id(userId)
                .stream()
                .filter(this::isCurrentlyValid)
                .map(certificateMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    @Override
    public CertificateDTO getByEnrollment(Long enrollmentId) {
        CourseEnrollment enrollment = courseEnrollmentRepository.findById(enrollmentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Enrollment not found"));

        Long studentScopedUserId = resolveStudentRestrictedUserId();
        if (studentScopedUserId != null && !studentScopedUserId.equals(enrollment.getUser().getId())) {
            throw new AccessDeniedException("Students can only access their own enrollment certificate");
        }

        Certificate certificate = certificateRepository.findByUser_IdAndCourse_Id(
                        enrollment.getUser().getId(), enrollment.getCourse().getId()
                )
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Certificate not found"));

        if (certificate.effectiveStatus() == CertificateStatus.REVOKED) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Certificate has been revoked");
        }
        if (!isCurrentlyValid(certificate)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Course assessment requirements have not been passed");
        }
        return certificateMapper.toResponse(certificate);
    }

    @Transactional(readOnly = true)
    @Override
    public List<StudentCertificateProgressItem> getMyCertificateProgress(Long userId) {
        List<CourseEnrollment> enrollments = courseEnrollmentRepository.findAllByUser_IdOrderByCreatedAtDesc(userId);
        if (enrollments.isEmpty()) {
            return List.of();
        }

        Set<Long> certifiedCourseIds = new HashSet<>();
        for (Certificate cert : certificateRepository.findAllByUser_Id(userId)) {
            if (isCurrentlyValid(cert) && cert.getCourse() != null) {
                certifiedCourseIds.add(cert.getCourse().getId());
            }
        }

        List<StudentCertificateProgressItem> items = new ArrayList<>();
        for (CourseEnrollment enrollment : enrollments) {
            if (Boolean.FALSE.equals(enrollment.getIsActive()) || enrollment.getCourse() == null) {
                continue;
            }
            Course course = enrollment.getCourse();
            if (certifiedCourseIds.contains(course.getId())) {
                continue;
            }

            List<Lesson> activeLessons = lessonRepository.findByCourseIdOrdered(course.getId()).stream()
                    .filter(CourseAssessmentService::activeLesson)
                    .toList();
            Set<Long> completedIds = new HashSet<>();
            for (LessonProgress lp : lessonProgressRepository.findAllByEnrollment_Id(enrollment.getId())) {
                if (lp.isCompleted() && lp.getLesson() != null) {
                    completedIds.add(lp.getLesson().getId());
                }
            }

            int total = activeLessons.size();
            int completed = (int) activeLessons.stream().filter(l -> completedIds.contains(l.getId())).count();
            double progressPercent = total == 0 ? 0.0 : BigDecimal.valueOf(completed * 100.0 / total)
                    .setScale(1, RoundingMode.HALF_UP).doubleValue();

            CourseAssessmentService.Grade grade = assessments.grade(course.getId(), userId);
            boolean planReady = assessments.plan(course.getId()).ready();
            boolean failedAnyRequired = hasFailedRequiredAssessment(course.getId(), userId);
            String effectiveExamStatus = failedAnyRequired ? "FAILED" : grade.status();
            boolean assessmentsPassed = !failedAnyRequired
                    && ("NO_ASSESSMENTS".equals(grade.status()) || "PASSED".equals(grade.status()))
                    && planReady;

            List<String> missing = new ArrayList<>();
            if (total == 0) {
                missing.add("Course does not have active lessons published yet");
            } else if (completed < total) {
                missing.add(String.format("Complete %d remaining lesson(s) (%d/%d done)", total - completed, completed, total));
            }

            if (!planReady) {
                missing.add("Course assessment grading plan is being finalized by instructor");
            } else if (failedAnyRequired) {
                String scoreStr = grade.overallScore() != null ? grade.overallScore() + "/10" : "below passing score";
                missing.add("Pass all required course assessments and meet the minimum overall passing score (current grade: " + scoreStr + ")");
            } else if ("IN_PROGRESS".equals(grade.status())) {
                missing.add("Complete all required graded quizzes/exams");
            } else if ("AWAITING_RESULTS".equals(grade.status())) {
                missing.add("Waiting for instructor to publish exam results");
            }

            boolean eligibleNow = total > 0 && completed >= total && assessmentsPassed;
            items.add(new StudentCertificateProgressItem(
                    enrollment.getId(),
                    course.getId(),
                    course.getName(),
                    course.getInstructor(),
                    completed,
                    total,
                    progressPercent,
                    effectiveExamStatus,
                    grade.overallScore(),
                    planReady,
                    eligibleNow,
                    List.copyOf(missing),
                    enrollment.getLastAccessedAt()
            ));
        }

        items.sort(Comparator.comparingDouble(StudentCertificateProgressItem::progressPercent).reversed());
        return List.copyOf(items);
    }

    @Transactional
    @Override
    public CertificateDTO revoke(Long certificateId, String reason, String revokedBy) {
        Certificate certificate = certificateRepository.findById(certificateId)
                .orElseThrow(() -> new ResourceNotFoundException("Certificate not found: " + certificateId));

        String cleanedReason = reason == null ? "" : reason.trim();
        if (cleanedReason.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Revocation reason is required");
        }

        certificate.setStatus(CertificateStatus.REVOKED);
        certificate.setRevokedAt(LocalDateTime.now());
        certificate.setRevokedReason(cleanedReason);
        certificate.setRevokedBy(revokedBy != null && !revokedBy.isBlank() ? revokedBy : "ADMIN");

        Certificate saved = certificateRepository.save(certificate);

        if (notificationService != null && saved.getUser() != null && saved.getCourse() != null) {
            notificationService.createOnce(
                    saved.getUser().getId(),
                    "certificate-revoked:" + saved.getId() + ":" + saved.getRevokedAt().toLocalDate(),
                    "Certificate Revoked: " + saved.getCourse().getName(),
                    "Your certificate for " + saved.getCourse().getName() + " was revoked. Reason: " + cleanedReason,
                    "/certificates"
            );
        }

        return certificateMapper.toResponse(saved);
    }

    @Transactional
    @Override
    public CertificateDTO reinstate(Long certificateId) {
        Certificate certificate = certificateRepository.findById(certificateId)
                .orElseThrow(() -> new ResourceNotFoundException("Certificate not found: " + certificateId));

        certificate.setStatus(CertificateStatus.ACTIVE);
        certificate.setRevokedAt(null);
        certificate.setRevokedReason(null);
        certificate.setRevokedBy(null);

        Certificate saved = certificateRepository.save(certificate);

        if (notificationService != null && saved.getUser() != null && saved.getCourse() != null && saved.getVerificationToken() != null) {
            notificationService.createOnce(
                    saved.getUser().getId(),
                    "certificate-reinstated:" + saved.getId() + ":" + LocalDateTime.now().toLocalDate(),
                    "Certificate Reinstated: " + saved.getCourse().getName(),
                    "Your certificate for " + saved.getCourse().getName() + " has been reinstated and is valid again.",
                    "/my-certificates/" + saved.getVerificationToken()
            );
        }

        return certificateMapper.toResponse(saved);
    }

    @Transactional
    @Override
    public SyncEligibleResponse syncEligibleCertificates(Long courseId) {
        List<CourseEnrollment> enrollments = courseId != null
                ? courseEnrollmentRepository.findAllByCourse_Id(courseId)
                : courseEnrollmentRepository.findAll();

        int checked = 0;
        int newlyIssued = 0;
        for (CourseEnrollment enrollment : enrollments) {
            if (Boolean.FALSE.equals(enrollment.getIsActive())
                    || enrollment.getUser() == null
                    || enrollment.getCourse() == null) {
                continue;
            }
            checked++;
            Long userId = enrollment.getUser().getId();
            Long cid = enrollment.getCourse().getId();
            if (certificateRepository.existsByUser_IdAndCourse_Id(userId, cid)) {
                continue;
            }
            if (eligible(enrollment)) {
                Certificate certificate = Certificate.builder()
                        .user(enrollment.getUser())
                        .course(enrollment.getCourse())
                        .status(CertificateStatus.ACTIVE)
                        .build();
                Certificate saved = certificateRepository.save(certificate);
                notifyCertificateEarned(saved != null ? saved : certificate);
                newlyIssued++;
            }
        }

        return new SyncEligibleResponse(checked, newlyIssued, LocalDateTime.now());
    }

    private void notifyCertificateEarned(Certificate certificate) {
        if (notificationService == null || certificate == null
                || certificate.getUser() == null || certificate.getCourse() == null) {
            return;
        }
        String tokenPart = certificate.getVerificationToken() != null
                ? "/my-certificates/" + certificate.getVerificationToken()
                : "/certificates";
        notificationService.createOnce(
                certificate.getUser().getId(),
                "certificate-issued:" + certificate.getUser().getId() + ":" + certificate.getCourse().getId(),
                "Certificate Earned: " + certificate.getCourse().getName(),
                "Congratulations! Your official certificate for " + certificate.getCourse().getName() + " is now ready to view, download, and share.",
                tokenPart
        );
    }

    private Long resolveStudentRestrictedUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return null;
        }
        boolean isStaff = auth.getAuthorities().stream()
                .anyMatch(a -> {
                    String name = a.getAuthority();
                    return "ROLE_ADMIN".equals(name)
                            || "ADMIN".equals(name)
                            || "ROLE_TEACHER".equals(name)
                            || "ROLE_CLASS_ADMIN".equals(name)
                            || "ROLE_PROGRAM_MANAGER".equals(name)
                            || "COURSE_REPORT_READ".equals(name)
                            || "CERTIFICATE_UPDATE".equals(name);
                });
        if (isStaff) {
            return null;
        }
        if (auth.getPrincipal() instanceof UserPrincipal principal && principal.getUser() != null) {
            return principal.getUser().getId();
        }
        return null;
    }

    private boolean isCurrentlyValid(Certificate certificate) {
        if (certificate == null || certificate.effectiveStatus() != CertificateStatus.ACTIVE) {
            return false;
        }
        if (certificate.getCourse() == null || certificate.getUser() == null) {
            return false;
        }
        return !hasFailedRequiredAssessment(certificate.getCourse().getId(), certificate.getUser().getId());
    }

    /**
     * Certificate-specific eligibility rule (isolated inside the certificate module):
     * 1. Learner must complete 100% of active lessons in the course.
     * 2. Course overall assessment eligibility ({@code assessments.canComplete}) must pass
     *    (covers weighted average >= passing threshold and complete assessment plan).
     * 3. Learner must NOT have failed any required (weighted) assessment individually.
     */
    private boolean eligible(CourseEnrollment enrollment) {
        Long courseId = enrollment.getCourse().getId();
        Long userId = enrollment.getUser().getId();
        var active = lessonRepository.findByCourseIdOrdered(courseId).stream()
                .filter(CourseAssessmentService::activeLesson).toList();
        var completed = lessonProgressRepository.findAllByEnrollment_Id(enrollment.getId()).stream()
                .filter(LessonProgress::isCompleted).map(p -> p.getLesson().getId()).toList();
        boolean allLessonsCompleted = !active.isEmpty()
                && active.stream().allMatch(l -> completed.contains(l.getId()));

        return allLessonsCompleted
                && assessments.canComplete(courseId, userId)
                && !hasFailedRequiredAssessment(courseId, userId);
    }

    /**
     * Checks within the certificate module whether the learner has failed the overall
     * course grade OR failed any individual required (weighted) assessment.
     */
    boolean hasFailedRequiredAssessment(Long courseId, Long userId) {
        if (courseId == null || userId == null) {
            return false;
        }

        // 1. Check course overall grade (e.g., passed individual exams, but weighted average < 5.0)
        CourseAssessmentService.Grade grade = assessments.grade(courseId, userId);
        if (grade != null && "FAILED".equals(grade.status())) {
            return true;
        }

        // 2. Collect required (weighted > 0%) exam IDs & verify per-exam passScore directly
        Set<Long> requiredExamIds = new HashSet<>();
        if (examRepository != null) {
            List<Exam> linkedExams = examRepository.findByCourseLink(courseId, null, null, false);
            List<Exam> requiredExams = linkedExams.stream()
                    .filter(e -> e.getId() != null
                            && e.getCourseWeight() != null
                            && e.getCourseWeight().signum() > 0)
                    .toList();

            if (!requiredExams.isEmpty()) {
                for (Exam exam : requiredExams) {
                    requiredExamIds.add(exam.getId());
                }

                Map<Long, GradebookPublishedItem> publishedByExamId = new HashMap<>();
                if (gradebookPublishedItemRepository != null) {
                    for (GradebookPublishedItem item : gradebookPublishedItemRepository
                            .findByCourse_IdAndStudent_IdOrderByPositionAsc(courseId, userId)) {
                        if (item.getExamId() != null) {
                            publishedByExamId.put(item.getExamId(), item);
                        }
                    }
                }

                Map<Long, ExamAttempt> bestAttempts = examAttemptRepository != null
                        ? CourseAssessmentService.best(examAttemptRepository.findAllByStudent_IdOrderByStartedAtDesc(userId))
                        : Map.of();

                for (Exam exam : requiredExams) {
                    GradebookPublishedItem publishedItem = publishedByExamId.get(exam.getId());
                    if (publishedItem != null && publishedItem.getScore() != null) {
                        if (exam.getPassScore() != null) {
                            BigDecimal max = exam.getMaxScore() != null && exam.getMaxScore().signum() > 0
                                    ? exam.getMaxScore() : BigDecimal.TEN;
                            BigDecimal normalizedPass = exam.getPassScore()
                                    .multiply(BigDecimal.TEN)
                                    .divide(max, 10, RoundingMode.HALF_UP);
                            if (publishedItem.getScore().compareTo(normalizedPass) < 0) {
                                return true;
                            }
                        }
                        continue;
                    }

                    ExamAttempt bestAttempt = bestAttempts.get(exam.getId());
                    if (bestAttempt != null && Boolean.FALSE.equals(ExamScoring.passed(bestAttempt))) {
                        return true;
                    }
                }
            }
        } else if (grade != null && grade.items() != null) {
            for (var item : grade.items()) {
                if (item.examId() != null && item.gradeWeight() != null && item.gradeWeight().signum() > 0) {
                    requiredExamIds.add(item.examId());
                }
            }
        }

        // 3. Also check assessmentOutcomes for any FAILED required assessment
        Map<Long, String> outcomes = assessments.assessmentOutcomes(courseId, userId);
        if (outcomes != null && !outcomes.isEmpty()) {
            for (Map.Entry<Long, String> entry : outcomes.entrySet()) {
                boolean isRequired = requiredExamIds.isEmpty() || requiredExamIds.contains(entry.getKey());
                if (isRequired && "FAILED".equals(entry.getValue())) {
                    return true;
                }
            }
        }
        return false;
    }
}
