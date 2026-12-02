package com.example.starter_project_2025.system.syllabus.dto.request;

/** API input records for SyllabusMaterial. */
public final class SyllabusMaterialRequests {
    private SyllabusMaterialRequests() {}

    public record MaterialInput(
            String title,
            String type,
            String url,
            String author,
            String publisher,
            Boolean mainMaterial,
            String note,
            Long topicId
    ) {
    }
}
