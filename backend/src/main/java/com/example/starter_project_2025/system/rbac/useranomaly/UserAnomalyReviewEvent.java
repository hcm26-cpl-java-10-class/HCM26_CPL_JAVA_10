package com.example.starter_project_2025.system.rbac.useranomaly;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
@Table(name = "user_anomaly_review_events", indexes = {
        @Index(name = "idx_anomaly_review_user_time", columnList = "user_id, reviewed_at"),
        @Index(name = "idx_anomaly_review_time_outcome", columnList = "reviewed_at, review_outcome")
})
@Getter
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserAnomalyReviewEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(name = "user_id", nullable = false)
    Long userId;

    @Column(name = "reviewed_by_id", nullable = false)
    Long reviewedById;

    @Column(name = "reviewed_by_email", nullable = false, length = 100)
    String reviewedByEmail;

    @Column(name = "reviewed_at", nullable = false)
    Instant reviewedAt;

    @Column(name = "reviewed_through", nullable = false)
    Instant reviewedThrough;

    @Column(name = "review_outcome", length = 24)
    String reviewOutcome;

    @Column(name = "review_note", length = 1000)
    String reviewNote;

    public UserAnomalyReviewEvent(
            Long userId,
            Long reviewedById,
            String reviewedByEmail,
            Instant reviewedAt,
            Instant reviewedThrough,
            String reviewOutcome,
            String reviewNote
    ) {
        this.userId = userId;
        this.reviewedById = reviewedById;
        this.reviewedByEmail = reviewedByEmail;
        this.reviewedAt = reviewedAt;
        this.reviewedThrough = reviewedThrough;
        this.reviewOutcome = reviewOutcome;
        this.reviewNote = reviewNote;
    }
}
