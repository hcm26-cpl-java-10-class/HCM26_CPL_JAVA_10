package com.example.starter_project_2025.system.audit.guard;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;

/** An IP address that is denied access to the API until {@code blockedUntil}. */
@Entity
@Table(name = "blocked_ips", uniqueConstraints = @UniqueConstraint(name = "uk_blocked_ip", columnNames = "ip_address"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BlockedIp {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "ip_address", nullable = false, length = 64)
    private String ipAddress;

    @Column(name = "blocked_until", nullable = false)
    private LocalDateTime blockedUntil;

    @Column(length = 500)
    private String reason;

    @Column(name = "blocked_by", length = 255)
    private String blockedBy;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;
}
