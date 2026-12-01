package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Standalone live interview session owned by a teacher/admin, independent of Exam and ExamAttempt.
 */
@Entity
@Table(
        name = "interview_session",
        indexes = {
                @Index(name = "idx_interview_session_owner", columnList = "owner_id"),
                @Index(name = "idx_interview_session_status", columnList = "status")
        }
)
@Getter
@Setter
@NoArgsConstructor
public class InterviewSession extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 2000)
    private String description;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Column(name = "room_code", nullable = false, unique = true, length = 16)
    private String roomCode;

    @Column(name = "scheduled_start")
    private LocalDateTime scheduledStart;

    @Column(name = "scheduled_end")
    private LocalDateTime scheduledEnd;

    @Column(name = "duration_minutes")
    private Integer durationMinutes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InterviewSessionStatus status = InterviewSessionStatus.WAITING;

    @Column(name = "allow_question_navigation", nullable = false)
    private Boolean allowQuestionNavigation = false;
}
