package com.example.starter_project_2025.system.demo.department;

import lombok.Builder;

import java.util.List;

@Builder
public record DepartmentImpactResponse(
        Long departmentId,
        String departmentCode,
        String departmentName,
        List<RelatedDepartment> descendants,
        List<RelatedMember> members
) {
    @Builder
    public record RelatedDepartment(Long id, String code, String name, String status) {}

    @Builder
    public record RelatedMember(Long id, String name, String email) {}
}
