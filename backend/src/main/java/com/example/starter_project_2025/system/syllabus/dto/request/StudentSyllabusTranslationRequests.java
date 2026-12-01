package com.example.starter_project_2025.system.syllabus.dto.request;

import java.util.List;

/** API input records for StudentSyllabusTranslation. */
public final class StudentSyllabusTranslationRequests {
    private StudentSyllabusTranslationRequests() {}

    public record IdsRequest(List<Long> ids) {}
}
