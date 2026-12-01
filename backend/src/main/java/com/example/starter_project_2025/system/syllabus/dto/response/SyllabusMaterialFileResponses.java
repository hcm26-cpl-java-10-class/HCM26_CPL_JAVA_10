package com.example.starter_project_2025.system.syllabus.dto.response;

/** API output records for SyllabusMaterialFile. */
public final class SyllabusMaterialFileResponses {
    private SyllabusMaterialFileResponses() {}

    public record UploadResponse(String url, String fileName) {}
}
