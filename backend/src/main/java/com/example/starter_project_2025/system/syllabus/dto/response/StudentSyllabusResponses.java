package com.example.starter_project_2025.system.syllabus.dto.response;

import java.util.List;

/** API output records for StudentSyllabus. */
public final class StudentSyllabusResponses {
    private StudentSyllabusResponses() {}

    public record Item(
            Long id,
            String code,
            String name,
            String description,
            long sectionCount
    ) {}

    public record CatalogPage(
            List<Item> items,
            int page,
            int size,
            long totalElements,
            int totalPages
    ) {}

    public record TopicView(
            Long id,
            String title,
            Integer orderIndex,
            List<Long> cloIds
    ) {}

    public record SectionView(
            Long id,
            String title,
            Integer orderIndex,
            String mission,
            List<TopicView> topics
    ) {}

    public record CloView(
            Long id,
            String code,
            String details,
            Integer orderIndex
    ) {}

    public record MaterialView(
            Long id,
            String title,
            String type,
            String url,
            String author,
            String publisher,
            boolean mainMaterial,
            String note,
            Long topicId
    ) {}

    public record Detail(
            Long id,
            String code,
            String name,
            String description,
            String teachingMethods,
            String degreeLevel,
            String timeAllocation,
            String studentResponsibilities,
            String requiredTools,
            Integer scoringScale,
            List<SectionView> sections,
            List<CloView> clos,
            List<MaterialView> materials
    ) {}

    public record RelatedCourse(Long id, String name, List<SyllabusCourseUsageResponses.MappingPair> mappings) {
        public RelatedCourse(Long id, String name) { this(id, name, null); }
    }
}
