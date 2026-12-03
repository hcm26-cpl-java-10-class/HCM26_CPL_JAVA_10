package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Dedicated invitation entity for standalone live interview sessions (isolated from exam_invitation).
 */
@Entity
@Table(
        name = "interview_invitation",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_interview_invitation_session_student",
                columnNames = {"session_id", "student_id"}
        ),
        indexes = {
                @Index(name = "idx_interview_inv_student", columnList = "student_id")
        }
)
@Getter
@Setter
@NoArgsConstructor
public class InterviewInvitation extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private InterviewSession session;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    private User student;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InterviewInvitationStatus status = InterviewInvitationStatus.PENDING;

    @Enumerated(EnumType.STRING)
    @Column(name = "invitation_source", nullable = false, length = 20)
    private InterviewInvitationSource invitationSource = InterviewInvitationSource.USER;

    @Column(name = "source_course_id")
    private Long sourceCourseId;

    @Column(name = "source_department_id")
    private Long sourceDepartmentId;

    @Column(length = 500)
    private String note;

    @Column(name = "sent_at")
    private LocalDateTime sentAt;

    @Column(name = "accepted_at")
    private LocalDateTime acceptedAt;

    @Column(name = "rejected_at")
    private LocalDateTime rejectedAt;

    @Column(name = "revoked_at")
    private LocalDateTime revokedAt;

    @Column(name = "revoked_reason", length = 500)
    private String revokedReason;

    @Column(name = "expires_at")
    private LocalDateTime expiresAt;
}
