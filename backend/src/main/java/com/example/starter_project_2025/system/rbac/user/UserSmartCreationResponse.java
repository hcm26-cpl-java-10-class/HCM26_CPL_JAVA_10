package com.example.starter_project_2025.system.rbac.user;

public record UserSmartCreationResponse(
        String firstName,
        String lastName,
        String username,
        String email,
        String employeeCode,
        String phone,
        String dateOfBirth,
        String gender,
        String description
) {
}
