package com.example.starter_project_2025.system.rbac.role_access_request.dto;

import jakarta.validation.constraints.Size;

public record ReviewRoleAccessRequestRequest(
        @Size(max = 500) String reviewNote
) {
}
