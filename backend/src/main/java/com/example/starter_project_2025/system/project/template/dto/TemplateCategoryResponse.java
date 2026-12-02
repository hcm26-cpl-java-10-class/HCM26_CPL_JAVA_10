package com.example.starter_project_2025.system.project.template.dto;

public record TemplateCategoryResponse(String name, String source, long templateCount,
        boolean canEdit, boolean canDelete) { }
