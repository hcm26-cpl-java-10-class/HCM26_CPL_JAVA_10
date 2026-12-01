package com.example.starter_project_2025.system.syllabus.dto.response;

import com.example.starter_project_2025.system.syllabus.enums.SyllabusStatus;

import java.util.List;

/** API output records for SyllabusWorkflow. */
public final class SyllabusWorkflowResponses {
    private SyllabusWorkflowResponses() {}

    public record ProgressCheck(
            String key,
            String label,
            boolean complete
    ) {}

    public record ProgressView(
            Long syllabusId,
            SyllabusStatus status,
            int completionPercent,
            boolean canPublish,
            List<ProgressCheck> checks,
            List<String> missing
    ) {}
}
