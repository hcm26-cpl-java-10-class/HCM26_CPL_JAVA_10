package com.example.starter_project_2025.system.demo.department;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(
        name = "department_outbox_events",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_department_outbox_event_key",
                columnNames = "event_key"
        )
)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class DepartmentOutboxEvent {

    @Id
    @Column(name = "event_id", nullable = false, updatable = false)
    UUID eventId;

    @Column(name = "department_id", nullable = false, updatable = false)
    Long departmentId;

    @Column(name = "event_type", nullable = false, length = 60, updatable = false)
    String eventType;

    @Column(name = "event_key", nullable = false, length = 180, updatable = false)
    String eventKey;

    @Lob
    @Column(name = "payload_json", nullable = false, updatable = false)
    String payloadJson;

    @Column(nullable = false, length = 20)
    String status;

    @Column(name = "attempt_count", nullable = false)
    int attemptCount;

    @Column(name = "created_at", nullable = false, updatable = false)
    Instant createdAt;

    @Column(name = "published_at")
    Instant publishedAt;

    static DepartmentOutboxEvent pending(
            Long departmentId,
            String eventType,
            String eventKey,
            String payloadJson,
            Instant createdAt
    ) {
        DepartmentOutboxEvent event = new DepartmentOutboxEvent();
        event.eventId = UUID.randomUUID();
        event.departmentId = departmentId;
        event.eventType = eventType;
        event.eventKey = eventKey;
        event.payloadJson = payloadJson;
        event.status = "PENDING";
        event.attemptCount = 0;
        event.createdAt = createdAt;
        return event;
    }
}
