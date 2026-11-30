package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttempt;
import com.example.starter_project_2025.system.exam.core.domain.Exam;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;

/**
 * Stores live questions asked during an exam interview session for a specific attempt.
 */
@Entity
@Table(name = "exam_interview_question")
@Getter
@Setter
@NoArgsConstructor
public class ExamInterviewQuestion extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "exam_id", nullable = false)
    private Exam exam;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "attempt_id", nullable = false)
    private ExamAttempt attempt;

    @Column(name = "source_question_id")
    private Long sourceQuestionId;

    @Column(nullable = false, length = 2000)
    private String questionText;

    @Column(nullable = false, length = 40)
    private String questionType = "ORAL";

    @Column(length = 255)
    private String topic;

    @Column(nullable = false)
    private int askedOrder = 1;

    @Column(precision = 8, scale = 2, nullable = false)
    private BigDecimal maxScore = BigDecimal.TEN;

    @Column(precision = 8, scale = 2)
    private BigDecimal score;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InterviewQuestionStatus status = InterviewQuestionStatus.ASKING;

    @Column(length = 2000)
    private String interviewerNote;
}
