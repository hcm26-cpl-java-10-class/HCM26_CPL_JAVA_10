package com.example.starter_project_2025.system.auth.twofactor;

import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "user_two_factor",
        uniqueConstraints = @UniqueConstraint(
                name = "uq_user_two_factor_user_id",
                columnNames = "user_id"
        )
)
@Getter
@Setter
@NoArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserTwoFactor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(
            name = "user_id",
            nullable = false,
            foreignKey = @ForeignKey(name = "fk_user_two_factor_user")
    )
    User user;

    @Column(nullable = false)
    boolean enabled;

    @Column(name = "encrypted_secret", length = 512)
    String encryptedSecret;

    @Column(name = "pending_encrypted_secret", length = 512)
    String pendingEncryptedSecret;

    @Column(name = "enabled_at")
    LocalDateTime enabledAt;

    @Column(name = "last_used_time_step")
    Long lastUsedTimeStep;
}
