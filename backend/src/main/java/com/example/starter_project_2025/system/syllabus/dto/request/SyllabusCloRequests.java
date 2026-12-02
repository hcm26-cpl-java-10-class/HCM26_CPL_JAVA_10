package com.example.starter_project_2025.system.syllabus.dto.request;

import java.util.List;

/** API input records for SyllabusClo. */
public final class SyllabusCloRequests {
    private SyllabusCloRequests() {}

    public record CloInput(
            String details
    ) {
    }

    public record BulkCloInput(List<String> details) {
    }
}
