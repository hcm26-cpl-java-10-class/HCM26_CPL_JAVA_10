package com.example.starter_project_2025.system.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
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
        name = "mock_interview_outbox",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_mock_interview_outbox_event_key",
                columnNames = "event_key"))
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class InterviewOutboxEvent extends BaseEntity {

    @Column(name = "event_key", nullable = false, length = 180)
    String eventKey;

    @Column(name = "tenant_id", nullable = false)
    Long tenantId;

    @Column(name = "actor_id")
    Long actorId;

    @Column(name = "aggregate_id")
    Long aggregateId;

    @Column(name = "event_type", nullable = false, length = 48)
    String eventType;

    @Column(name = "correlation_id", nullable = false, length = 100)
    String correlationId;

    @Lob
    @Column(name = "recipient_ids", nullable = false)
    String recipientIds;

    @Column(length = 180)
    String title;

    @Column(length = 1000)
    String message;

    @Column(name = "target_url", length = 500)
    String targetUrl;

    @Column(name = "occurred_at", nullable = false)
    Instant occurredAt;

    @Column(name = "delivered_at")
    Instant deliveredAt;
}
