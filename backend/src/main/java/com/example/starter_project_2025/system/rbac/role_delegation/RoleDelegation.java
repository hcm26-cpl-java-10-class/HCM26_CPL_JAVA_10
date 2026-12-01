package com.example.starter_project_2025.system.rbac.role_delegation;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.time.LocalDateTime;

@Entity
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@Table(
        name = "role_delegations",
        indexes = {
                @Index(name = "idx_role_delegation_delegator", columnList = "delegator_id"),
                @Index(name = "idx_role_delegation_delegatee_role_status",
                        columnList = "delegatee_id,role_id,status"),
                @Index(name = "idx_role_delegation_status_start_end",
                        columnList = "status,start_at,end_at")
        }
)
@FieldDefaults(level = AccessLevel.PRIVATE)
public class RoleDelegation extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "delegator_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    User delegator;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "delegatee_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    User delegatee;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "role_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    Role role;

    @Column(name = "role_name", nullable = false, length = 100)
    String roleName;

    @NotNull
    @Column(name = "start_at", nullable = false)
    LocalDateTime startAt;

    @NotNull
    @Column(name = "end_at", nullable = false)
    LocalDateTime endAt;

    @NotBlank
    @Size(max = 1000)
    @Column(nullable = false, length = 1000)
    String reason;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    RoleDelegationStatus status;

    @Column(name = "revoked_at")
    LocalDateTime revokedAt;

    @Size(max = 500)
    @Column(name = "revoke_reason", length = 500)
    String revokeReason;

    @Builder.Default
    @Column(name = "granted_by_delegation", nullable = false)
    Boolean grantedByDelegation = false;
}
