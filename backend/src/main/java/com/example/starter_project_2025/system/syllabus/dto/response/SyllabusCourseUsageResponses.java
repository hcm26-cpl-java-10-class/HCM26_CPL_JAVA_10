package com.example.starter_project_2025.system.syllabus.dto.response;

import java.util.List;

/** REST response shape retained from the original Course Usage endpoint. */
public final class SyllabusCourseUsageResponses {
    private SyllabusCourseUsageResponses() {}
    public record CourseCandidate(Long id, String name, String status, boolean active, List<Long> syllabusIds) {}
    public record CourseLink(Long id, String name, String status, boolean active, boolean primary, boolean canUnlink) {
        public CourseLink(Long id, String name, String status, boolean active) { this(id, name, status, active, true, !"PUBLISHED".equals(status)); }
    }
    public record MappingPair(Long topicId, Long lessonId) {}
    public record MappingItem(Long id, String title, String section) {}
    public record MappingPreview(List<MappingItem> topics, List<MappingItem> lessons, List<MappingPair> mappings) {}

    public record UsageRow(Long syllabusId, String syllabusCode, String syllabusName,
                           String syllabusStatus, boolean syllabusActive, int courseCount,
                           List<CourseLink> courses) {}
}
