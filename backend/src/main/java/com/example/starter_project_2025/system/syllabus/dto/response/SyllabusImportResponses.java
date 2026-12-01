package com.example.starter_project_2025.system.syllabus.dto.response;

/** API output records for SyllabusImport. */
public final class SyllabusImportResponses {
    private SyllabusImportResponses() {}

    public record ImportSummary(int syllabuses, int clos, int sections, int topics, int materials) {}
}
