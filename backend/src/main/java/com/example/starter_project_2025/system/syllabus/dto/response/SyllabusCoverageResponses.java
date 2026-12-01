package com.example.starter_project_2025.system.syllabus.dto.response;

import java.util.List;

/** API output records for SyllabusCoverage. */
public final class SyllabusCoverageResponses {
    private SyllabusCoverageResponses() {}

    public record CloCoverage(Long id, String code, String details, int topicCount) {}

    public record TopicCoverage(Long id, Long sectionId, String title, List<Long> cloIds) {}

    public record CoverageView(Long syllabusId, int totalClos, int coveredClos,
                               int coveragePercent, int unlinkedTopics,
                               List<CloCoverage> clos, List<TopicCoverage> topics) {}
}
