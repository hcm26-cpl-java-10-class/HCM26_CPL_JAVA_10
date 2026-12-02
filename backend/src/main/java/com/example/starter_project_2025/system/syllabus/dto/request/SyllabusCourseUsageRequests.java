package com.example.starter_project_2025.system.syllabus.dto.request;

import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.MappingPair;

import java.util.List;

/** API input records for SyllabusCourseUsage. */
public final class SyllabusCourseUsageRequests {
    private SyllabusCourseUsageRequests() {}

    public record MappingRequest(List<MappingPair> mappings) {}
}
