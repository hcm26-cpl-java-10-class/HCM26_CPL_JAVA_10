package com.example.starter_project_2025.system.auth.loginactivity;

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
@Table(name = "login_lockout_events", indexes = {
        @Index(name = "idx_login_lockout_user_time", columnList = "user_id, locked_at"),
        @Index(name = "idx_login_lockout_time", columnList = "locked_at")
})
@Getter
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class LoginLockoutEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(name = "user_id", nullable = false)
    Long userId;

    @Column(name = "locked_at", nullable = false)
    Instant lockedAt;

    public LoginLockoutEvent(Long userId, Instant lockedAt) {
        this.userId = userId;
        this.lockedAt = lockedAt;
    }
}
