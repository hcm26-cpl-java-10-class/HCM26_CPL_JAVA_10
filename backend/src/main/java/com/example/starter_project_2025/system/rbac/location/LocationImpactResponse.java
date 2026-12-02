package com.example.starter_project_2025.system.rbac.location;

import java.util.List;

public record LocationImpactResponse(
        List<LocationReference> childLocations,
        List<DepartmentReference> departments
) {
    public record LocationReference(Long id, String code, String name) {}

    public record DepartmentReference(Long id, String code, String name) {}
}
