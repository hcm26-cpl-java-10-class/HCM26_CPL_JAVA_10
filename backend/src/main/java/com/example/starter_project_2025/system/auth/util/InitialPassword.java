package com.example.starter_project_2025.system.auth.util;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

public final class InitialPassword {

    private static final DateTimeFormatter BIRTH_DATE = DateTimeFormatter.ofPattern("ddMMyyyy");
    private static final int MAX_LETTERS = 40;

    private InitialPassword() {
    }

    public static String from(String email, LocalDate dateOfBirth) {
        if (email == null || email.isBlank()) {
            throw new IllegalArgumentException("Email is required");
        }
        if (dateOfBirth == null) {
            throw new IllegalArgumentException("Date of Birth is required");
        }

        int at = email.indexOf('@');
        String local = at >= 0 ? email.substring(0, at) : email;
        StringBuilder letters = new StringBuilder();
        for (char character : local.toCharArray()) {
            if ((character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z')) {
                letters.append(character);
            }
        }

        String name = letters.length() == 0 ? "User" : letters.toString();
        if (name.length() > MAX_LETTERS) {
            name = name.substring(0, MAX_LETTERS);
        }
        name = name.substring(0, 1).toUpperCase(Locale.ROOT)
                + name.substring(1).toLowerCase(Locale.ROOT);
        return name + dateOfBirth.format(BIRTH_DATE);
    }
}
