package com.example.starter_project_2025.system.demo.department;

import java.util.List;

public record DepartmentUserDTO(
        Long id,
        String fullName,
        String email,
        List<String> roles,
        String status,
        String studentCode
) {
}
