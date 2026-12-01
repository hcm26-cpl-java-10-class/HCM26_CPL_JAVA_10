package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Stores a participant's written answer and the teacher's evaluation for one interview question.
 */
@Entity
@Table(
        name = "interview_answer_evaluation",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_interview_ans_eval_part_q",
                columnNames = {"participant_id", "question_id"}
        )
)
@Getter
@Setter
@NoArgsConstructor
public class InterviewAnswerEvaluation extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "participant_id", nullable = false)
    private InterviewParticipant participant;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id", nullable = false)
    private InterviewSessionQuestion question;

    @Column(name = "answer_text", columnDefinition = "TEXT")
    private String answerText;

    @Enumerated(EnumType.STRING)
    @Column(name = "answer_status", nullable = false, length = 20)
    private InterviewAnswerStatus answerStatus = InterviewAnswerStatus.DRAFT;

    @Column(name = "answered_at")
    private Instant answeredAt;

    @Column(precision = 8, scale = 2)
    private BigDecimal score;

    @Column(length = 2000)
    private String feedback;

    @Enumerated(EnumType.STRING)
    @Column(name = "evaluation_status", nullable = false, length = 20)
    private InterviewEvaluationStatus evaluationStatus = InterviewEvaluationStatus.PENDING;

    @Column(name = "graded_at")
    private Instant gradedAt;
}
