package com.example.starter_project_2025.system.auth.util;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertEquals;

class InitialPasswordTest {

    @Test
    void combinesEmailLocalPartAndBirthDate() {
        assertEquals(
                "an.nguyen31012000",
                InitialPassword.from("an.nguyen@example.com", LocalDate.of(2000, 1, 31))
        );
    }
}
