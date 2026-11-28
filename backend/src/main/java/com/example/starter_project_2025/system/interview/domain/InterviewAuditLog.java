package com.example.starter_project_2025.system.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.time.Instant;

@Entity
@Table(name = "mock_interview_audit_logs")
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class InterviewAuditLog extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    Long tenantId;

    @Column(name = "interview_id")
    Long interviewId;

    @Column(name = "actor_id", nullable = false)
    Long actorId;

    @Column(nullable = false, length = 48)
    String action;

    @Column(name = "correlation_id", nullable = false, length = 100)
    String correlationId;

    @Lob
    @Column(name = "before_state")
    String beforeState;

    @Lob
    @Column(name = "after_state")
    String afterState;

    @Column(name = "occurred_at", nullable = false)
    Instant occurredAt;
}
