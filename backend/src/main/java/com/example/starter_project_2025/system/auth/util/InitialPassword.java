package com.example.starter_project_2025.system.auth.util;

import lombok.experimental.UtilityClass;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/**
 * Initial password of an account created by an import without a password: the email local part
 * (preserved exactly) followed by the date of birth as ddMMyyyy.
 * Example: an.nguyen@company.com and 2000-01-31 give {@code an.nguyen31012000}.
 *
 * The account is marked "must change password", so the person chooses their own password at the first sign-in.
 */
@UtilityClass
public class InitialPassword {

    private static final DateTimeFormatter BIRTH_DATE = DateTimeFormatter.ofPattern("ddMMyyyy");

    public static String from(String email, LocalDate dateOfBirth) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Email is required");
        }
        if (dateOfBirth == null) {
            throw new IllegalArgumentException("Date of Birth is required");
        }

        int at = email.indexOf('@');
        String local = at >= 0 ? email.substring(0, at) : email;
        return local + dateOfBirth.format(BIRTH_DATE);
    }
}
