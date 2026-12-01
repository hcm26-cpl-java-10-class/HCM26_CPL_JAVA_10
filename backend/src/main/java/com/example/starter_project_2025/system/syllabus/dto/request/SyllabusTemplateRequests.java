package com.example.starter_project_2025.system.syllabus.dto.request;

/** API input records for SyllabusTemplate. */
public final class SyllabusTemplateRequests {
    private SyllabusTemplateRequests() {}

    public record CopyInput(Long sourceId, String code, String name) {}
}
