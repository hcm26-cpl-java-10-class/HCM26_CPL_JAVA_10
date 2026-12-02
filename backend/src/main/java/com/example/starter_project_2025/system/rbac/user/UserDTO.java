package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.crud.dto.BaseDTO;
import com.example.starter_project_2025.base.crud.dto.OnCreate;
import com.example.starter_project_2025.base.crud.dto.OnUpdate;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalDate;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;

import static com.fasterxml.jackson.annotation.JsonProperty.Access.READ_ONLY;
import static com.fasterxml.jackson.annotation.JsonProperty.Access.WRITE_ONLY;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserDTO extends BaseDTO {

    @NotBlank(groups = OnCreate.class, message = "Email is required")
    @Email(groups = {OnCreate.class, OnUpdate.class}, message = "Email should be valid")
    String email;

    String userCode;

    @NotBlank(groups = OnCreate.class, message = "Username is required")
    @Pattern(regexp = "^[A-Za-z0-9._-]{3,50}$", groups = {OnCreate.class, OnUpdate.class},
            message = "Username must be 3-50 characters: letters, digits, '.', '_' or '-'")
    String username;

    @Size(max = 50, groups = {OnCreate.class, OnUpdate.class}, message = "Employee code must not exceed 50 characters")
    String employeeCode;

    @Size(max = 30, groups = {OnCreate.class, OnUpdate.class}, message = "Phone must not exceed 30 characters")
    String phone;

    @Size(max = 500, groups = {OnCreate.class, OnUpdate.class}, message = "Description must not exceed 500 characters")
    String description;

    @JsonProperty(access = WRITE_ONLY)
    @Size(min = 8, groups = {OnCreate.class, OnUpdate.class}, message = "Password must be at least 8 characters long")
    String password;

    @NotNull(groups = OnCreate.class, message = "Date of birth is required")
    LocalDate dateOfBirth;

    @NotNull(groups = OnCreate.class, message = "Gender is required")
    Gender gender;

    @NotBlank(groups = OnCreate.class, message = "First name is required")
    String firstName;

    String lastName;

    Long tenantId;
    Long departmentId;

    String departmentName;

    Set<Long> departmentIds;

    Set<String> departmentNames;

    boolean clearDepartment;

    @NotEmpty(groups = OnCreate.class, message = "At least one role is required")
    Set<Long> roleIds;

    @JsonProperty(access = READ_ONLY)
    String status;

    @JsonProperty(access = READ_ONLY)
    Boolean isGuest;

    @JsonProperty(access = READ_ONLY)
    Instant temporaryLockedUntil;

    @JsonProperty(access = READ_ONLY)
    Instant lockedUntil;

    @JsonProperty(access = READ_ONLY)
    User.LockSource lockSource;

    public Instant getLockedUntil() {
        return "LOCKED".equals(status)
                && lockedUntil != null
                && lockedUntil.isAfter(Instant.now())
                ? lockedUntil
                : null;
    }

    public Instant getTemporaryLockedUntil() {
        return !"LOCKED".equals(status)
                && temporaryLockedUntil != null
                && temporaryLockedUntil.isAfter(Instant.now())
                ? temporaryLockedUntil
                : null;
    }
}
