package com.example.starter_project_2025.system.demo.department;

import lombok.Builder;

import java.util.List;

@Builder
public record DepartmentImportPreviewResponse(
        int totalRows,
        int validRows,
        List<RowIssue> errors
) {
    @Builder
    public record RowIssue(int rowNumber, String message) {}
}
