package com.example.starter_project_2025.system.exam.core.dto;

import java.math.BigDecimal;
import com.example.starter_project_2025.base.crud.dto.BaseDTO;
import com.example.starter_project_2025.base.crud.dto.OnCreate;
import com.example.starter_project_2025.base.crud.dto.OnUpdate;
import com.example.starter_project_2025.system.exam.core.domain.ExamCategory;
import com.example.starter_project_2025.system.exam.core.domain.ExamStatus;
import com.example.starter_project_2025.system.exam.core.domain.ExamType;
import com.example.starter_project_2025.system.exam.core.domain.LatePolicy;
import com.example.starter_project_2025.system.exam.result.domain.ResultVisibility;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import com.example.starter_project_2025.system.question.core.dto.QuestionDTO;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.List;

import static com.fasterxml.jackson.annotation.JsonProperty.Access.READ_ONLY;

@Getter @Setter
public class ExamDTO extends BaseDTO {

    /** Ten nguoi tao (chi de hien thi, he thong tu dien). */
    @JsonProperty(access = READ_ONLY)
    private String createdByName;

    /** So loi moi da tao cho de thi (chi de hien thi). */
    @JsonProperty(access = READ_ONLY)
    private Long invitationCount;

    /** So bai da nop dang cho giao vien cham (chi de hien thi). */
    @JsonProperty(access = READ_ONLY)
    private Long pendingGradingCount;

    /** Da co sinh vien lam bai hay chua (dung de khoa sua/them/xoa cau hoi; chi de hien thi). */
    @JsonProperty(access = READ_ONLY)
    private Boolean hasAttempts;

    @NotBlank(groups = OnCreate.class)
    @Size(max = 200, groups = {OnCreate.class, OnUpdate.class})
    private String title;

    @NotNull(groups = OnCreate.class)
    @Min(value = 1, groups = {OnCreate.class, OnUpdate.class})
    private Integer durationMinutes;

    private ExamStatus status;

    private LocalDateTime startTime;

    private LocalDateTime endTime;

    @JsonIgnore
    private boolean scheduleProvided;

    public void setStartTime(LocalDateTime startTime) {
        this.startTime = startTime;
        this.scheduleProvided = true;
    }

    public void setEndTime(LocalDateTime endTime) {
        this.endTime = endTime;
        this.scheduleProvided = true;
    }

    private Long version;

    @Min(value = 1, groups = {OnCreate.class, OnUpdate.class}, message = "maxAttempts phải >= 1")
    private Integer maxAttempts;

    private Boolean shuffleQuestions;

    private Boolean shuffleOptions;

    private Boolean showAnswersAfterExam;

    @DecimalMin(value = "0", groups = {OnCreate.class, OnUpdate.class}, message = "passScore phải >= 0")
    private BigDecimal passScore;

    @DecimalMin(value="0", groups={OnCreate.class,OnUpdate.class})
    @DecimalMax(value="100", groups={OnCreate.class,OnUpdate.class})
    @jakarta.validation.constraints.Digits(integer=3,fraction=2,groups={OnCreate.class,OnUpdate.class})
    private BigDecimal courseWeight;
    @JsonIgnore private boolean courseWeightProvided;
    public void setCourseWeight(BigDecimal weight) {
        this.courseWeight=weight;
        this.courseWeightProvided=true;
    }

    @DecimalMin(value = "0.01", groups = {OnCreate.class, OnUpdate.class}, message = "maxScore phải > 0")
    @DecimalMax(value = "1000", groups = {OnCreate.class, OnUpdate.class}, message = "maxScore tối đa 1000")
    private BigDecimal maxScore;

    private LatePolicy latePolicy;

    @Min(value = 1, groups = {OnCreate.class, OnUpdate.class}, message = "latePenaltyPercent phải từ 1 đến 100")
    @Max(value = 100, groups = {OnCreate.class, OnUpdate.class}, message = "latePenaltyPercent phải từ 1 đến 100")
    private Integer latePenaltyPercent;

    @Min(value = 0, groups = {OnCreate.class, OnUpdate.class}, message = "lateGraceMinutes phải >= 0")
    private Integer lateGraceMinutes;

    private ResultVisibility resultVisibility;

    private ExamType examType;

    @JsonProperty(access = READ_ONLY)
    private List<QuestionType> allowedQuestionTypes;

    private ExamCategory category;

    private List<Long> questionIds;

    @JsonProperty(access = READ_ONLY)
    private List<QuestionDTO> questions;

    @JsonProperty(access = READ_ONLY)
    private Integer totalPoints;

    @Size(max = 100, groups = {OnCreate.class, OnUpdate.class})
    private String accessCode;

    // NEW (anti-cheat)
    private Boolean antiCheatEnabled;
    private Boolean detectTabSwitch;
    private Boolean blockCopyPaste;
    private Boolean requireFullscreen;
    private Boolean singleSession;
    private Boolean cameraProctoring;
    private Boolean notifyOnViolation;
    /** Chi dat luc tao de thi (null = mac dinh 35 do / 2 giay / 20%); khi doc luon tra ve gia tri dang ap dung. */
    private Integer headTurnAngleDeg;
    private Integer headTurnSeconds;
    private Integer fastSubmitPercent;

    /** Nguong canh bao AI cua de thi (1-99, medium < high); null = mac dinh 30 / 70. Khi doc luon tra ve gia tri dang ap dung. */
    @Min(value = 1, groups = {OnCreate.class, OnUpdate.class}, message = "aiMediumThreshold phải từ 1 đến 99")
    @Max(value = 99, groups = {OnCreate.class, OnUpdate.class}, message = "aiMediumThreshold phải từ 1 đến 99")
    private Integer aiMediumThreshold;
    @Min(value = 1, groups = {OnCreate.class, OnUpdate.class}, message = "aiHighThreshold phải từ 1 đến 99")
    @Max(value = 99, groups = {OnCreate.class, OnUpdate.class}, message = "aiHighThreshold phải từ 1 đến 99")
    private Integer aiHighThreshold;

    // ---- Tu danh gia / danh gia cheo (UFR-EXM-012) ----
    private Boolean selfReviewEnabled;
    private Boolean peerReviewEnabled;
    @Min(value = 1, groups = {OnCreate.class, OnUpdate.class}, message = "peerReviewCount phải >= 1")
    @Max(value = 5, groups = {OnCreate.class, OnUpdate.class}, message = "peerReviewCount tối đa 5")
    private Integer peerReviewCount;
    private Boolean peerReviewAnonymous;
    private Boolean peerReviewShowReference;

    // ---- Lien ket voi course / section / lesson (tuy chon) ----
    private Long courseId;
    private Long sectionId;
    private Long lessonId;
    /** Ten hien thi (chi doc, he thong tu dien). */
    @JsonProperty(access = READ_ONLY)
    private String courseName;
    @JsonProperty(access = READ_ONLY)
    private String sectionTitle;
    @JsonProperty(access = READ_ONLY)
    private String lessonTitle;

    /** true khi request co gui it nhat mot trong courseId/sectionId/lessonId (ke ca gia tri null = go lien ket). */
    @JsonIgnore
    private boolean courseLinkProvided;

    public void setCourseId(Long courseId) {
        this.courseId = courseId;
        this.courseLinkProvided = true;
    }

    public void setSectionId(Long sectionId) {
        this.sectionId = sectionId;
        this.courseLinkProvided = true;
    }

    public void setLessonId(Long lessonId) {
        this.lessonId = lessonId;
        this.courseLinkProvided = true;
    }

    @JsonProperty(access = READ_ONLY)
    private Boolean hasPassword;
}