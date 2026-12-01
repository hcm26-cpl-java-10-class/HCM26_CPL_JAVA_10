package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

/**
 * Snapshot question configured for a standalone live interview session.
 */
@Entity
@Table(
        name = "interview_session_question",
        indexes = {
                @Index(name = "idx_interview_sq_session_order", columnList = "session_id, display_order")
        }
)
@Getter
@Setter
@NoArgsConstructor
public class InterviewSessionQuestion extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private InterviewSession session;

    @Column(name = "source_question_id")
    private Long sourceQuestionId;

    @Column(name = "question_text", nullable = false, length = 2000)
    private String questionText;

    @Column(name = "question_type", nullable = false, length = 40)
    private String questionType = "ORAL";

    @Column(length = 255)
    private String topic;

    @Column(name = "evaluation_criteria", length = 1000)
    private String evaluationCriteria;

    @Column(name = "time_limit_seconds")
    private Integer timeLimitSeconds;

    @Column(name = "max_score", precision = 8, scale = 2, nullable = false)
    private BigDecimal maxScore = BigDecimal.TEN;

    @Column(name = "display_order", nullable = false)
    private int displayOrder = 1;
}
