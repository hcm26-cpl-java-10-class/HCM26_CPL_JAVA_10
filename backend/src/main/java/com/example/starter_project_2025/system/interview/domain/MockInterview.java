package com.example.starter_project_2025.system.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.time.Instant;

@Entity
@Table(
        name = "mock_interviews",
        indexes = {
                @Index(name = "ix_mock_interviews_status_start", columnList = "status, starts_at"),
                @Index(name = "ix_mock_interviews_tenant_student_start", columnList = "tenant_id, student_id, starts_at"),
                @Index(name = "ix_mock_interviews_tenant_interviewer_start", columnList = "tenant_id, interviewer_id, starts_at")
        })
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class MockInterview extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    Long tenantId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "interview_type_id", nullable = false)
    InterviewType interviewType;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    User student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "interviewer_id", nullable = false)
    User interviewer;

    @Column(name = "starts_at", nullable = false)
    Instant startsAt;

    @Column(name = "time_zone", nullable = false, length = 64)
    String timeZone;

    @Column(name = "meeting_url", length = 1000)
    String meetingUrl;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    InterviewSessionStatus status;

    @Version
    Long version;

    @OneToOne(mappedBy = "interview", fetch = FetchType.LAZY)
    InterviewScorecard scorecard;
}
