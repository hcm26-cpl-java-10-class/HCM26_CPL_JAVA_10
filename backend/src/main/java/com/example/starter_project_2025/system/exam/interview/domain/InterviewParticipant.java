package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Participant record and waiting-queue state for one student inside an InterviewSession.
 */
@Entity
@Table(
        name = "interview_participant",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_interview_participant_session_student",
                columnNames = {"session_id", "student_id"}
        ),
        indexes = {
                @Index(name = "idx_interview_part_session_queue", columnList = "session_id, queue_order")
        }
)
@Getter
@Setter
@NoArgsConstructor
public class InterviewParticipant extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private InterviewSession session;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invitation_id")
    private InterviewInvitation invitation;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InterviewParticipantStatus status = InterviewParticipantStatus.WAITING;

    @Column(name = "queue_order", nullable = false)
    private int queueOrder = 1;

    @Column(name = "joined_at")
    private Instant joinedAt;

    @Column(name = "called_at")
    private Instant calledAt;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    /** Normalized 10-point total score: sum(score) / sum(maxScore) * 10, null if total maxScore = 0. */
    @Column(name = "total_score", precision = 8, scale = 2)
    private BigDecimal totalScore;

    @Column(name = "raw_earned_score", precision = 10, scale = 2)
    private BigDecimal rawEarnedScore;

    @Column(name = "raw_max_score", precision = 10, scale = 2)
    private BigDecimal rawMaxScore;

    @Column(name = "overall_feedback", length = 2000)
    private String overallFeedback;

    @Column(name = "evaluated_by")
    private Long evaluatedBy;

    @Column(name = "evaluated_at")
    private Instant evaluatedAt;
}
