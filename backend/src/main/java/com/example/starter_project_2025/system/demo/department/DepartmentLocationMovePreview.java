package com.example.starter_project_2025.system.demo.department;

import lombok.Builder;

import java.util.List;

@Builder
public record DepartmentLocationMovePreview(
        String targetLocationName,
        List<DepartmentMoveItem> departments
) {
    @Builder
    public record DepartmentMoveItem(
            Long id,
            String code,
            String name,
            String sourceLocationName,
            int memberCount,
            int childCount
    ) {}
}
