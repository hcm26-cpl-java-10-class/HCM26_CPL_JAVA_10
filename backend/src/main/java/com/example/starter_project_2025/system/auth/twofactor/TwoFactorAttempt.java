package com.example.starter_project_2025.system.auth.twofactor;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;

import java.time.Instant;

@Entity
@Table(
        name = "two_factor_attempt",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_two_factor_attempt_user_ip",
                columnNames = {"user_id", "client_ip_hash"}
        ),
        indexes = @Index(name = "idx_two_factor_attempt_window", columnList = "window_started_at")
)
@Getter
@Setter
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class TwoFactorAttempt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(name = "user_id", nullable = false)
    Long userId;

    @Column(name = "client_ip_hash", nullable = false, length = 64)
    String clientIpHash;

    @Column(name = "failed_attempts", nullable = false)
    int failedAttempts;

    @Column(name = "window_started_at", nullable = false)
    Instant windowStartedAt;
}
