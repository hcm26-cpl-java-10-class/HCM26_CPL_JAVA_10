package com.example.starter_project_2025.system.auth.loginactivity;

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
@Table(name = "login_activity_events", indexes = {
        @Index(name = "idx_login_activity_user_time", columnList = "user_id, occurred_at"),
        @Index(name = "idx_login_activity_time", columnList = "occurred_at")
})
@Getter
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class LoginActivityEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(name = "user_id", nullable = false)
    Long userId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    LoginActivityOutcome outcome;

    @Column(name = "occurred_at", nullable = false)
    Instant occurredAt;

    public LoginActivityEvent(Long userId, LoginActivityOutcome outcome, Instant occurredAt) {
        this.userId = userId;
        this.outcome = outcome;
        this.occurredAt = occurredAt;
    }
}
