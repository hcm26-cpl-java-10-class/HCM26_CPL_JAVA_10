package com.example.starter_project_2025.system.syllabus.dto.response;

/** API output records for SyllabusMaterial. */
public final class SyllabusMaterialResponses {
    private SyllabusMaterialResponses() {}

    public record MaterialView(
            Long id,
            String title,
            String type,
            String url,
            String author,
            String publisher,
            boolean mainMaterial,
            String note,
            Long topicId
    ) {
    }
}
