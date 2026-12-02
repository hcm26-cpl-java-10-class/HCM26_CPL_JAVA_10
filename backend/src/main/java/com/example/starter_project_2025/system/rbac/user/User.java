
package com.example.starter_project_2025.system.rbac.user;

import java.time.LocalDateTime;
import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportEntity;
import com.example.starter_project_2025.base.dataio.exporter.annotation.ExportField;
import com.example.starter_project_2025.base.dataio.importer.annotation.ImportField;
import com.example.starter_project_2025.base.dataio.importer.annotation.ImportHash;
import com.example.starter_project_2025.base.dataio.template.annotation.ImportEntity;
import com.example.starter_project_2025.init.annotation.ResourceMenu;
import com.example.starter_project_2025.init.annotation.ResourcePermission;
import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.workspace.domain.MeetingNoteAttendee;

import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;
import org.hibernate.annotations.ColumnDefault;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;

@Entity
@Inheritance(strategy = InheritanceType.JOINED)
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@Table(name = "users")
@FieldDefaults(level = AccessLevel.PRIVATE)
@ImportEntity("user")
@ExportEntity(fileName = "users", sheetName = "Users")
@ResourcePermission("USER")
@ResourceMenu(
        title = "Users",
        group = "RBAC Management",
        icon = "users",
        url = "/users",
        order = 1,
        permission = "USER_READ"
)
public class User extends BaseEntity {

    public enum LockSource {
        ADMIN,
        LOGIN_PROTECTION
    }

    @Column(unique = true, nullable = false)
    @ImportField(name = "Email", required = true)
    @ExportField(name = "Email")
    String email;

    @Column(name = "user_code", unique = true, length = 64)
    String userCode;

    @Builder.Default
    @Column(name = "user_type", nullable = false, length = 30)
    String userType = "USER";

    /**
     * Export-only column.
     * Password is never exported as a hash.
     */
    @Transient
    @ExportField(name = "Password")
    String password;

    /**
     * Password hash used for authentication.
     */
    @Column(nullable = false)
    @ImportHash
    @ImportField(name = "Password")
    String passwordHash;

    @Column(nullable = false, length = 100)
    @ImportField(name = "First Name", required = true)
    @ExportField(name = "First Name")
    String firstName;

    @Column(length = 100)
    @ImportField(name = "Last Name")
    @ExportField(name = "Last Name")
    String lastName;

    @Column(name = "date_of_birth")
    @ImportField(name = "Date of Birth")
    @ExportField(name = "Date of Birth")
    LocalDate dateOfBirth;

    @Column(length = 10)
    @ImportField(name = "Gender")
    @ExportField(name = "Gender")
    String gender;

    @Column(name = "tenant_id")
    Long tenantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(
            name = "tenant_id",
            insertable = false,
            updatable = false
    )
    Tenant tenant;

    @Column(unique = true, length = 50)
    @ImportField(name = "Username")
    @ExportField(name = "Username")
    String username;

    @Column(name = "employee_code", unique = true, length = 50)
    @ImportField(name = "Employee Code")
    @ExportField(name = "Employee Code")
    String employeeCode;

    @Column(length = 20)
    @ImportField(name = "Phone")
    @ExportField(name = "Phone")
    String phone;

    @Column(length = 500)
    @ImportField(name = "Description")
    @ExportField(name = "Description")
    String description;

    @Builder.Default
    @Column(nullable = false)
    Boolean locked = false;

    @Column(name = "failed_login_lockout_level", nullable = false)
    @ColumnDefault("0")
    int failedLoginLockoutLevel;

    @Column(name = "locked_until")
    Instant lockedUntil;

    @Enumerated(EnumType.STRING)
    @Column(name = "lock_source", length = 32)
    LockSource lockSource;

    @Enumerated(EnumType.STRING)
    @Column(name = "lock_reason", length = 32)
    UserLockReason lockReason;

    @Column(name = "failed_login_attempts")
    Integer failedLoginAttempts;

    @Column(name = "failed_login_lockout_count")
    Integer failedLoginLockoutCount;

    @Builder.Default
    @Column(name = "failed_login_lockout_total", nullable = false)
    @ColumnDefault("0")
    Integer failedLoginLockoutTotal = 0;

    @Column(name = "failed_login_window_started_at")
    Instant failedLoginWindowStartedAt;

    @Column(name = "temporary_locked_until")
    Instant temporaryLockedUntil;

    @Column(name = "login_failure_reset_at")
    Instant loginFailureResetAt;

    @Builder.Default
    @Column(name = "must_change_password", nullable = false)
    @ColumnDefault("false")
    Boolean mustChangePassword = false;

    @Column(name = "last_login_at")
    LocalDateTime lastLoginAt;

    /** Temporary block set by an admin; the account is usable again once this moment has passed. */
    @Column(name = "blocked_until")
    LocalDateTime blockedUntil;

    @Column(name = "block_reason", length = 500)
    String blockReason;

    public boolean isTemporarilyBlocked() {
        return blockedUntil != null && blockedUntil.isAfter(LocalDateTime.now());
    }

    public boolean hasActiveLock() {
        return Boolean.TRUE.equals(locked) || isTemporarilyBlocked();
    }

    @Builder.Default
    @Column(name = "is_guest", nullable = false)
    @ColumnDefault("false")
    Boolean isGuest = false;

    @Builder.Default
    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(
            name = "user_departments",
            joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "department_id"),
            uniqueConstraints = @UniqueConstraint(
                    name = "uk_user_departments_user_dept",
                    columnNames = {"user_id", "department_id"}
            )
    )
    Set<Department> departments = new HashSet<>();

    @Builder.Default
    @ManyToMany(fetch = FetchType.LAZY)
    @ExportField(name = "Roles", relation = true, path = "name")
    @ImportField(
            name = "Roles",
            lookupEntity = Role.class,
            lookupField = "name",
            separator = ","
    )
    @JoinTable(
            name = "user_roles",
            joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "role_id"),
            uniqueConstraints = @UniqueConstraint(
                    name = "uk_user_roles_user_role",
                    columnNames = {"user_id", "role_id"}
            )
    )
    Set<Role> roles = new HashSet<>();

    @Builder.Default
    @OneToMany(mappedBy = "user", fetch = FetchType.LAZY)
    Set<MeetingNoteAttendee> meetingNoteAttendances = new HashSet<>();

    public void setTenant(Tenant tenant) {
        this.tenant = tenant;
        this.tenantId = tenant == null ? null : tenant.getId();
    }

    @PrePersist
    @PreUpdate
    private void initializeTenantId() {

        if (tenantId == null && tenant != null) {
            tenantId = tenant.getId();
        }

        if (userType == null || userType.isBlank()) {
            userType = "USER";
        }

        // Default guest status for normal user accounts.
        if (isGuest == null) {
            isGuest = false;
        }

        if (locked == null) {
            locked = false;
        }

        if (failedLoginLockoutTotal == null) {
            failedLoginLockoutTotal = 0;
        }

        if (mustChangePassword == null) {
            mustChangePassword = false;
        }

        if (departments == null) {
            departments = new HashSet<>();
        }

        if (roles == null) {
            roles = new HashSet<>();
        }

        if (meetingNoteAttendances == null) {
            meetingNoteAttendances = new HashSet<>();
        }
    }

    public String getFullName() {
        return firstName + (lastName != null ? " " + lastName : "");
    }
}
