package com.example.starter_project_2025.system.rbac.role_delegation.dto;

import jakarta.validation.constraints.Size;

public record RevokeRoleDelegationRequest(
        @Size(max = 500) String revokeReason
) {
}
