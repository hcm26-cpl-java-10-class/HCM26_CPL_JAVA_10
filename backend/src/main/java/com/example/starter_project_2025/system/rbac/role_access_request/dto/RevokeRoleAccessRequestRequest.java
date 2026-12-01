package com.example.starter_project_2025.system.rbac.role_access_request.dto;

import jakarta.validation.constraints.Size;

public record RevokeRoleAccessRequestRequest(
        @Size(max = 500) String revokeReason
) {
}
