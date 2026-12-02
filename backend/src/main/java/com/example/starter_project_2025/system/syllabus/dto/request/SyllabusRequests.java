package com.example.starter_project_2025.system.syllabus.dto.request;

import java.util.List;

/** API input records for Syllabus. */
public final class SyllabusRequests {
    private SyllabusRequests() {}

    public record SyllabusInput(
            String code,
            String name,
            String description
    ) {
    }

    public record SectionInput(
            String title,
            Integer orderIndex,
            String mission
    ) {
    }

    public record BulkSectionInput(
            List<String> titles
    ) {
    }

    public record TopicInput(
            String title,
            Integer orderIndex
    ) {
    }

    public record InformationInput(
            String code,
            String name,
            String description,
            String teachingMethods,
            String degreeLevel,
            String timeAllocation,
            String studentResponsibilities,
            String requiredTools,
            Integer scoringScale
    ) {
    }
}
