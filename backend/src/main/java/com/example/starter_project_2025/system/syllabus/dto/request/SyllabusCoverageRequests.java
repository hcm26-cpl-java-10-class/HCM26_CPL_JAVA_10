package com.example.starter_project_2025.system.syllabus.dto.request;

import java.util.List;

/** API input records for SyllabusCoverage. */
public final class SyllabusCoverageRequests {
    private SyllabusCoverageRequests() {}

    public record TopicLinkInput(List<Long> cloIds) {}
}
