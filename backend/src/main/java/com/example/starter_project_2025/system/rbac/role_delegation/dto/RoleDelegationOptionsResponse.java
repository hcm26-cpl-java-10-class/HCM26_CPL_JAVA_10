package com.example.starter_project_2025.system.rbac.role_delegation.dto;

import java.util.List;

public record RoleDelegationOptionsResponse(
        List<RoleDelegationOptionResponse> delegableRoles,
        List<RoleDelegationOptionResponse> roleFilterOptions,
        List<RoleDelegationUserOptionResponse> eligibleUsers
) {
}
