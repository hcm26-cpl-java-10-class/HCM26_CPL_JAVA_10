package com.example.starter_project_2025.system.rbac.role_access_request;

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
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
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
        name = "role_access_requests",
        indexes = {
                @Index(name = "idx_role_access_request_requester_status", columnList = "requester_id,status"),
                @Index(name = "idx_role_access_request_role_status", columnList = "requested_role_id,status")
        }
)
@FieldDefaults(level = AccessLevel.PRIVATE)
public class RoleAccessRequest extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requester_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    User requester;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "requested_role_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    Role requestedRole;

    @Column(name = "requested_role_name", nullable = false, length = 100)
    String requestedRoleName;

    @NotBlank
    @Size(max = 1000)
    @Column(nullable = false, length = 1000)
    String reason;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    RoleAccessRequestStatus status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewer_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    User reviewer;

    @Size(max = 500)
    @Column(name = "review_note", length = 500)
    String reviewNote;

    @Column(name = "reviewed_at")
    LocalDateTime reviewedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "revoked_by_id")
    @OnDelete(action = OnDeleteAction.SET_NULL)
    User revokedBy;

    @Column(name = "revoked_at")
    LocalDateTime revokedAt;

    @Size(max = 500)
    @Column(name = "revoke_reason", length = 500)
    String revokeReason;
}
