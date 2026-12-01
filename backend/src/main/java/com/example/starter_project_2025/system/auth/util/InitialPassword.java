package com.example.starter_project_2025.system.auth.util;

import lombok.experimental.UtilityClass;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;

/**
 * Initial password of an account created by an import without a password: the part of the email before
 * the @ (kept as it is written) followed by the date of birth as ddMMyyyy.
 * Example: an.nguyen@company.com and 2000-01-31 give {@code an.nguyen31012000}.
 *
 * It always satisfies {@link PasswordPolicy} (8-64 characters, a letter and a digit): when the part before
 * the @ has no letter, "User" is put in front of it, and a very long part is cut so that the whole password
 * stays within the maximum length. Imported accounts are marked to change this password at first sign-in.
 */
@UtilityClass
public class InitialPassword {

    private static final DateTimeFormatter BIRTH_DATE = DateTimeFormatter.ofPattern("ddMMyyyy");
    private static final int BIRTH_DATE_LENGTH = 8;

    public static String from(String email, LocalDate dateOfBirth) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Email is required");
        }
        if (dateOfBirth == null) {
            throw new IllegalArgumentException("Date of Birth is required");
        }

        int at = email.indexOf('@');
        String local = (at >= 0 ? email.substring(0, at) : email).replaceAll("\\s", "");

        if (local.chars().noneMatch(Character::isLetter)) {
            local = "User" + local;
        }

        int maxLocalLength = PasswordPolicy.MAX_LENGTH - BIRTH_DATE_LENGTH;
        if (local.length() > maxLocalLength) {
            local = local.substring(0, maxLocalLength);
        }

        return local + dateOfBirth.format(BIRTH_DATE);
    }
}
