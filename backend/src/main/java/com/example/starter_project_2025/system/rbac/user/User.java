package com.example.starter_project_2025.system.rbac.user;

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

import java.time.LocalDate;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

@Entity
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

    @Column(unique = true, nullable = false)
    @ImportField(name = "Email", required = true)
    @ExportField(name = "Email")
    String email;

    @Column(name = "user_code", unique = true, length = 64)
    String userCode;

    /**
     * Export-only column. It is deliberately transient and always null, so the exported file has an
     * empty "Password" column that an administrator can fill in and import again. The password hash
     * is never exported.
     */
    @Transient
    @ExportField(name = "Password")
    String password;

    /**
     * The import accepts an empty Password cell and derives the initial password from the email and
     * date of birth. The account is marked to change it at first sign-in. Passwords are never exported.
     */
    @Column(nullable = false)
    @ImportHash
    @ImportField(name = "Password", required = false)
    String passwordHash;

    @Column(nullable = false, length = 100)
    @ImportField(name = "First Name", required = true)
    @ExportField(name = "First Name")
    String firstName;

    @Column(length = 100)
    @ImportField(name = "Last Name")
    @ExportField(name = "Last Name")
    String lastName;

    @Column(name = "tenant_id")
    Long tenantId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tenant_id", insertable = false, updatable = false)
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

    @Column(name = "date_of_birth")
    @ImportField(name = "Date of Birth")
    @ExportField(name = "Date of Birth")
    LocalDate dateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    @ImportField(name = "Gender")
    @ExportField(name = "Gender")
    Gender gender;

    @Column(name = "failed_login_attempts")
    Integer failedLoginAttempts;

    @Column(name = "failed_login_lockout_count")
    Integer failedLoginLockoutCount;

    @Column(name = "failed_login_lockout_total")
    @Builder.Default
    Integer failedLoginLockoutTotal = 0;

    @Column(name = "failed_login_window_started_at")
    Instant failedLoginWindowStartedAt;

    @Column(name = "temporary_locked_until")
    Instant temporaryLockedUntil;

    @Builder.Default
    @Column(nullable = false)
    Boolean locked = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "lock_reason", length = 32)
    UserLockReason lockReason;

    @Builder.Default
    @Column(name = "is_guest", nullable = false)
    Boolean isGuest = false;

    /**
     * True while the person still has a first password they did not choose (the generated password of an
     * imported account): after signing in they are sent to change it. Null counts as false, so accounts
     * that existed before this column was added are not affected.
     */
    @Column(name = "must_change_password")
    Boolean mustChangePassword;

    @Builder.Default
    @ManyToMany(fetch = FetchType.LAZY)
    @ExportField(name = "Departments", relation = true, path = "code")
    @ImportField(name = "Departments", lookupEntity = Department.class, lookupField = "code", separator = ",")
    @JoinTable(
            name = "user_departments",
            joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "department_id")
    )
    Set<Department> departments = new HashSet<>();

    @Builder.Default
    @ManyToMany(fetch = FetchType.LAZY)
    @ExportField(name = "Roles", relation = true, path = "name")
    @ImportField(name = "Roles", lookupEntity = Role.class, lookupField = "name", separator = ",")
    @JoinTable( name = "user_roles",
                joinColumns = @JoinColumn(name = "user_id"),
                inverseJoinColumns = @JoinColumn(name = "role_id"))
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
        if (tenantId == null && tenant != null) tenantId = tenant.getId();
        if (getIsActive() == null) {
            setIsActive(true);
        }
        if (locked == null) {
            locked = false;
        }
        if (isGuest == null) {
            isGuest = false;
        }
    }

    public String getFullName() {
        return firstName + (lastName != null ? " " + lastName : "");
    }
}
