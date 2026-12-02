package com.example.starter_project_2025.system.rbac.useranomaly;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.experimental.FieldDefaults;

import java.time.Instant;

@Entity
@Table(name = "session_security_events", indexes = {
        @Index(name = "idx_session_security_created", columnList = "created_at"),
        @Index(name = "idx_session_security_user_created", columnList = "user_id, created_at"),
        @Index(name = "idx_session_security_type_severity", columnList = "event_type, severity")
})
@Getter
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class SessionSecurityEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(name = "user_id", nullable = false)
    Long userId;

    @Column(name = "session_id", length = 64)
    String sessionId;

    @Enumerated(EnumType.STRING)
    @Column(name = "event_type", nullable = false, length = 48)
    SessionSecurityEventType type;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    SessionSecuritySeverity severity;

    @Column(name = "ip_address", length = 64)
    String ipAddress;

    @Column(name = "user_agent", length = 512)
    String userAgent;

    @Column(name = "device_id", length = 36)
    String deviceId;

    @Column(length = 240)
    String detail;

    @Column(name = "created_at", nullable = false)
    Instant createdAt;

    @Column(nullable = false)
    boolean reviewed;

    @Enumerated(EnumType.STRING)
    @Column(name = "review_outcome", length = 24)
    UserAnomalyReviewOutcome reviewOutcome;

    @Column(name = "review_note", length = 1000)
    String reviewNote;

    @Column(name = "reviewed_by_id")
    Long reviewedById;

    @Column(name = "reviewed_by_email", length = 100)
    String reviewedByEmail;

    @Column(name = "reviewed_at")
    Instant reviewedAt;

    public SessionSecurityEvent(
            Long userId,
            String sessionId,
            SessionSecurityEventType type,
            SessionSecuritySeverity severity,
            String ipAddress,
            String userAgent,
            String deviceId,
            String detail,
            Instant createdAt
    ) {
        this.userId = userId;
        this.sessionId = sessionId;
        this.type = type;
        this.severity = severity;
        this.ipAddress = ipAddress;
        this.userAgent = userAgent;
        this.deviceId = deviceId;
        this.detail = detail;
        this.createdAt = createdAt;
    }

    public void markReviewed(UserAnomalyReviewOutcome outcome, String note, Long reviewerId, String reviewerEmail, Instant now) {
        this.reviewed = true;
        this.reviewOutcome = outcome;
        this.reviewNote = note;
        this.reviewedById = reviewerId;
        this.reviewedByEmail = reviewerEmail;
        this.reviewedAt = now;
    }
}
