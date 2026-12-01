package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.system.auth.util.PasswordPolicy;
import com.example.starter_project_2025.system.rbac.role.Role;

import java.time.LocalDate;
import java.util.Collection;

/** Rules for the personal data of an account, shared by the user form and the import. */
public final class UserAccountRules {

    public static final LocalDate EARLIEST_BIRTH_DATE = LocalDate.of(1900, 1, 1);

    /** Role of a student: such an account gets a student code (userCode) and needs no employee code. */
    public static final String STUDENT_ROLE = "STUDENT";

    private UserAccountRules() {
    }

    /** The date of birth must exist, not be in the future and not be before 1900. */
    public static void validateBirthDate(LocalDate dateOfBirth, ValidationContext ctx) {
        if (dateOfBirth == null) {
            return;
        }
        if (dateOfBirth.isAfter(LocalDate.now())) {
            ctx.add("dateOfBirth", "Date of birth cannot be in the future");
        } else if (dateOfBirth.isBefore(EARLIEST_BIRTH_DATE)) {
            ctx.add("dateOfBirth", "Date of birth cannot be before 1900");
        }
    }

    /** A password that is given must follow the password policy. */
    public static void validatePassword(String password, ValidationContext ctx) {
        if (password == null) {
            return;
        }
        String problem = PasswordPolicy.validate(password);
        if (problem != null) {
            ctx.add("password", problem);
        }
    }

    /** True when one of the roles is STUDENT. */
    public static boolean hasStudentRole(Collection<Role> roles) {
        return roles != null && roles.stream().anyMatch(r -> STUDENT_ROLE.equalsIgnoreCase(r.getName()));
    }

    /** True when at least one role is not STUDENT (ADMIN, TEACHER, PROGRAM_MANAGER, MENTOR, CLASS_ADMIN...). */
    public static boolean hasNonStudentRole(Collection<Role> roles) {
        return roles != null && roles.stream().anyMatch(r -> !STUDENT_ROLE.equalsIgnoreCase(r.getName()));
    }

    /** An account with a role other than STUDENT must have an employee code; a student-only account need not. */
    public static void validateEmployeeCode(Collection<Role> roles, String employeeCode, ValidationContext ctx) {
        if (hasNonStudentRole(roles) && (employeeCode == null || employeeCode.isBlank())) {
            ctx.add("employeeCode", "Employee code is required for roles other than STUDENT");
        }
    }
}
