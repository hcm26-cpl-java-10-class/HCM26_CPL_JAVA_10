package com.example.starter_project_2025.system.syllabus.dto.response;

/** API output records for SyllabusClo. */
public final class SyllabusCloResponses {
    private SyllabusCloResponses() {}

    public record CloView(
            Long id,
            String code,
            String details,
            Integer orderIndex
    ) {
    }
}
