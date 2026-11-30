package com.example.starter_project_2025.system.exam.core.domain;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.init.annotation.ResourceMenu;
import com.example.starter_project_2025.init.annotation.ResourcePermission;
import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.demo.lesson.Lesson;
import com.example.starter_project_2025.system.demo.section.Section;
import com.example.starter_project_2025.system.question.core.domain.Question;
import jakarta.persistence.*;
import org.hibernate.annotations.ColumnDefault;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.ArrayList;
import java.util.List;
import com.example.starter_project_2025.system.exam.pool.domain.ExamQuestionPoolVersion;
import com.example.starter_project_2025.system.exam.result.domain.ResultVisibility;

@Entity
@Table(name = "exam")
@ResourcePermission("EXAM")
@ResourceMenu(
        title = "Assessments",
        group = "Assessment Management",
        icon = "book-open",
        url = "/exams",
        order = 1,
        permission = "EXAM_READ"
)
@Getter @Setter @NoArgsConstructor
public class Exam extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false)
    private int durationMinutes;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 20)
    @ColumnDefault("'PUBLISHED'")
    private ExamStatus status = ExamStatus.PUBLISHED;

    /** Khung gio mo/dong tuy chon (BR-UNI-14). Null = mo tu do. */
    @Column(name = "start_time")
    private LocalDateTime startTime;

    @Column(name = "end_time")
    private LocalDateTime endTime;

    @Version
    @Column(name = "version")
    private Long version;

    @Column(nullable = false)
    private Integer maxAttempts = 1;

    @Column(nullable = false)
    private Boolean shuffleQuestions = false;

    @Column(nullable = false)
    private Boolean shuffleOptions = false;

    @Column(nullable = false)
    private Boolean showAnswersAfterExam = false;

    @Column(precision = 8, scale = 2)
    private BigDecimal passScore;

    @Column(precision = 5, scale = 2)
    private BigDecimal courseWeight;

    @Column(nullable = false, precision = 8, scale = 2)
    private BigDecimal maxScore = BigDecimal.TEN;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private LatePolicy latePolicy = LatePolicy.NOT_ALLOWED;

    private Integer latePenaltyPercent;

    @Column(nullable = false)
    private Integer lateGraceMinutes = 0;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ResultVisibility resultVisibility = ResultVisibility.IMMEDIATE;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ExamType examType = ExamType.MIXED;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private ExamCategory category = ExamCategory.ASSIGNMENT;

    @Column(length = 100)
    private String accessCode;

    // ===== NEW (anti-cheat): cau hinh chong gian lan theo tung de (mac dinh TAT) =====
    @Column(nullable = false)
    private Boolean antiCheatEnabled = false;

    /** Dem so lan roi tab / chuyen cua so. */
    @Column(nullable = false)
    private Boolean detectTabSwitch = false;

    /** Chan copy/cut/paste/chuot phai/phim tat F12,Ctrl+U,Ctrl+P. */
    @Column(nullable = false)
    private Boolean blockCopyPaste = false;

    /** Yeu cau toan man hinh, ghi lai khi thoat. */
    @Column(nullable = false)
    private Boolean requireFullscreen = false;

    /** Phat hien mo bai thi o nhieu tab/thiet bi. */
    @Column(nullable = false)
    private Boolean singleSession = false;

    /** Giam sat bang camera: chup anh luc vao thi, phat hien tat/che/roi camera, nhieu nguoi. */
    @Column(nullable = false)
    @ColumnDefault("false")
    private Boolean cameraProctoring = false;

    // ---- He so chong gian lan (chon luc tao de thi, khong sua duoc sau do; null = dung mac dinh) ----
    public static final int DEFAULT_HEAD_TURN_ANGLE_DEG = 35;
    public static final int DEFAULT_HEAD_TURN_SECONDS = 2;
    public static final int DEFAULT_FAST_SUBMIT_PERCENT = 20;

    /** Goc quay dau (do) tu day tro len bi tinh la vi pham HEAD_TURNED. */
    private Integer headTurnAngleDeg;
    /** Quay dau lien tuc bao nhieu giay thi bi tinh la vi pham. */
    private Integer headTurnSeconds;
    /** Nop bai nhanh hon bao nhieu % thoi luong bai thi thi bi canh bao. */
    private Integer fastSubmitPercent;

    public int headTurnAngleOrDefault() {
        return headTurnAngleDeg != null ? headTurnAngleDeg : DEFAULT_HEAD_TURN_ANGLE_DEG;
    }

    public int headTurnSecondsOrDefault() {
        return headTurnSeconds != null ? headTurnSeconds : DEFAULT_HEAD_TURN_SECONDS;
    }

    public int fastSubmitPercentOrDefault() {
        return fastSubmitPercent != null ? fastSubmitPercent : DEFAULT_FAST_SUBMIT_PERCENT;
    }

    // ---- Nguong canh bao AI (% bai viet/code nghi do AI) theo tung de thi; null = dung mac dinh 30 / 70 ----
    public static final int DEFAULT_AI_MEDIUM_THRESHOLD = 30;
    public static final int DEFAULT_AI_HIGH_THRESHOLD = 70;

    /** Tu muc nay tro len bai bi canh bao "Possibly AI" (mau vang). */
    private Integer aiMediumThreshold;
    /** Tu muc nay tro len bai bi canh bao "Likely AI" (mau do). */
    private Integer aiHighThreshold;

    public int aiMediumOrDefault() {
        return aiMediumThreshold != null ? aiMediumThreshold : DEFAULT_AI_MEDIUM_THRESHOLD;
    }

    public int aiHighOrDefault() {
        return aiHighThreshold != null ? aiHighThreshold : DEFAULT_AI_HIGH_THRESHOLD;
    }

    /** LOW / MEDIUM / HIGH cua mot ty le AI theo nguong cua de thi nay. */
    public String aiLevelOf(int percent) {
        return percent >= aiHighOrDefault() ? "HIGH" : percent >= aiMediumOrDefault() ? "MEDIUM" : "LOW";
    }

    /** Hien thong bao cho nguoi thi khi he thong ghi nhan vi pham. */
    @Column(nullable = false)
    @ColumnDefault("false")
    private Boolean notifyOnViolation = false;

    // ===== Tu danh gia / danh gia cheo (UFR-EXM-012) =====
    /** Bat tinh nang tu danh gia (chinh nguoi lam bai cham lai bai cua minh). */
    @Column(nullable = false)
    @ColumnDefault("false")
    private Boolean selfReviewEnabled = false;

    /** Bat tinh nang danh gia cheo (sinh vien cung ky thi cham bai cua nhau). */
    @Column(nullable = false)
    @ColumnDefault("false")
    private Boolean peerReviewEnabled = false;

    /** So nguoi danh gia cheo cho moi bai lam. */
    @Column(nullable = false)
    @ColumnDefault("2")
    private Integer peerReviewCount = 2;

    /** An danh reviewer khi xem bai lam duoc cham. */
    @Column(nullable = false)
    @ColumnDefault("true")
    private Boolean peerReviewAnonymous = true;

    /** Cho reviewer xem dap an mau / rubric mo ta khi cham. */
    @Column(nullable = false)
    @ColumnDefault("false")
    private Boolean peerReviewShowReference = false;

    /** Course / section / lesson ma bai thi thuoc ve (co the de trong). Xoa course/section/lesson thi chi go lien ket. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "course_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Course course;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "section_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Section section;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "lesson_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    private Lesson lesson;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "exam_question",
            joinColumns = @JoinColumn(name = "exam_id"),
            inverseJoinColumns = @JoinColumn(name = "question_id"),
            uniqueConstraints = @UniqueConstraint(
                    name = "uk_exam_question_exam_question",
                    columnNames = {"exam_id", "question_id"}
            )
    )
    private Set<Question> questions = new HashSet<>();

    @OneToMany(
            mappedBy = "exam",
            cascade = CascadeType.ALL
    )
    @OrderBy("versionNumber ASC")
    private List<ExamQuestionPoolVersion> questionPoolVersions =
            new ArrayList<>();
}
