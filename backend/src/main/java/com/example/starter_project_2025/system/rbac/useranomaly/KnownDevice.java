package com.example.starter_project_2025.system.rbac.useranomaly;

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
import lombok.experimental.FieldDefaults;

import java.time.Instant;

@Entity
@Table(name = "known_devices",
        uniqueConstraints = @UniqueConstraint(name = "uk_known_device_user_id", columnNames = {"user_id", "device_id"}),
        indexes = @Index(name = "idx_known_device_user", columnList = "user_id"))
@Getter
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class KnownDevice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @Column(name = "user_id", nullable = false)
    Long userId;

    @Column(name = "device_id", nullable = false, length = 36)
    String deviceId;

    @Column(name = "user_agent", length = 512)
    String userAgent;

    @Column(name = "first_seen_at", nullable = false)
    Instant firstSeenAt;

    @Column(name = "last_seen_at", nullable = false)
    Instant lastSeenAt;

    @Column(nullable = false)
    boolean trusted;

    public KnownDevice(Long userId, String deviceId, String userAgent, Instant now) {
        this.userId = userId;
        this.deviceId = deviceId;
        this.userAgent = userAgent;
        this.firstSeenAt = now;
        this.lastSeenAt = now;
        this.trusted = false;
    }

    public void seen(String userAgent, Instant now) {
        this.userAgent = userAgent;
        this.lastSeenAt = now;
    }

    public void trust(Instant now) {
        this.trusted = true;
        this.lastSeenAt = now;
    }
}
