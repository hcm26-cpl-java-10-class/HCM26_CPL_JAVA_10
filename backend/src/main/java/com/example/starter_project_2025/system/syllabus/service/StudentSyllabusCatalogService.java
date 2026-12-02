
package com.example.starter_project_2025.system.syllabus.service;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.syllabus.dto.response.StudentSyllabusResponses.CatalogPage;
import com.example.starter_project_2025.system.syllabus.dto.response.StudentSyllabusResponses.CloView;
import com.example.starter_project_2025.system.syllabus.dto.response.StudentSyllabusResponses.Detail;
import com.example.starter_project_2025.system.syllabus.dto.response.StudentSyllabusResponses.Item;
import com.example.starter_project_2025.system.syllabus.dto.response.StudentSyllabusResponses.MaterialView;
import com.example.starter_project_2025.system.syllabus.dto.response.StudentSyllabusResponses.RelatedCourse;
import com.example.starter_project_2025.system.syllabus.dto.response.StudentSyllabusResponses.SectionView;
import com.example.starter_project_2025.system.syllabus.dto.response.StudentSyllabusResponses.TopicView;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses;
import com.example.starter_project_2025.system.syllabus.entity.Syllabus;
import com.example.starter_project_2025.system.syllabus.entity.SyllabusClo;
import com.example.starter_project_2025.system.syllabus.entity.SyllabusTopicCloLink;
import com.example.starter_project_2025.system.syllabus.enums.SyllabusStatus;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusCloRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusCourseUsageRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusSectionRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusTopicCloLinkRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusTopicRepository;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class StudentSyllabusCatalogService {

    private final SyllabusRepository syllabuses;
    private final SyllabusSectionRepository sections;
    private final SyllabusTopicRepository topics;
    private final SyllabusCloRepository clos;
    private final SyllabusTopicCloLinkRepository topicCloLinks;
    private final SyllabusCourseUsageRepository courseUsage;

    /** Only published, active courses; never expose draft or inactive Syllabus details. */
    public List<RelatedCourse> relatedCourses(Long syllabusId) {
        syllabuses.findById(syllabusId)
                .filter(s -> s.getStatus() == SyllabusStatus.PUBLISHED
                        && Boolean.TRUE.equals(s.getIsActive()))
                .orElseThrow(() -> new ResourceNotFoundException("Published Syllabus not found"));
        return courseUsage.findPublishedActiveBySyllabus(syllabusId).stream()
                .map(course -> new RelatedCourse(course.getId(), course.getName(), course.getReviewedSyllabusIds().contains(syllabusId)
                    ? course.getSyllabusTopicMappings().stream().filter(m -> syllabusId.equals(m.getSyllabusId()))
                    .map(m -> new SyllabusCourseUsageResponses.MappingPair(m.getTopicId(), m.getLessonId())).toList()
                    : null))
                .toList();
    }

    // Search and pagination for Published syllabuses.
    public CatalogPage list(
            String rawQuery,
            String searchBy,
            String sortBy,
            int page
    ) {
        String query = rawQuery == null
                ? ""
                : rawQuery.strip();

        if (query.length() > 100) {
            query = query.substring(0, 100);
        }

        String field = switch (
                searchBy == null
                        ? ""
                        : searchBy.toLowerCase(Locale.ROOT)
                ) {
            case "code", "name" ->
                    searchBy.toLowerCase(Locale.ROOT);
            default -> "all";
        };

        String sortField =
                "code".equalsIgnoreCase(sortBy)
                        ? "code"
                        : "name";

        String pattern =
                "%" + query.toLowerCase(Locale.ROOT) + "%";

        Page<Syllabus> result =
                syllabuses.searchPublished(
                        SyllabusStatus.PUBLISHED,
                        query,
                        field,
                        pattern,
                        PageRequest.of(
                                Math.max(0, page),
                                9,
                                Sort.by(sortField)
                                        .ascending()
                                        .and(
                                                Sort.by("id")
                                                        .ascending()
                                        )
                        )
                );

        List<Item> items = result.getContent()
                .stream()
                .map(s -> new Item(
                        s.getId(),
                        s.getCode(),
                        s.getName(),
                        s.getDescription(),
                        sections.countBySyllabus_Id(
                                s.getId()
                        )
                ))
                .toList();

        return new CatalogPage(
                items,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }

    // Student detail:
    // Draft or inactive syllabus must not be exposed.
    public Detail detail(Long id) {

        Syllabus s = syllabuses.findById(id)
                .filter(value ->
                        value.getStatus()
                                == SyllabusStatus.PUBLISHED
                                && Boolean.TRUE.equals(
                                value.getIsActive()
                        )
                )
                .orElseThrow(
                        () -> new ResourceNotFoundException(
                                "Published Syllabus not found"
                        )
                );

        // Resolve Topic-CLO links only AFTER checking Published + Active.
        // A single query avoids per-Topic lookups, and the allowed set ensures
        // this response never exposes CLOs belonging to another Syllabus.
        List<SyllabusClo> syllabusClos = clos.findBySyllabus_IdOrderByOrderIndexAsc(id);
        Set<Long> allowedCloIds = new HashSet<>();
        for (SyllabusClo clo : syllabusClos) {
            allowedCloIds.add(clo.getId());
        }
        Map<Long, List<Long>> topicCloIds = new HashMap<>();
        for (SyllabusTopicCloLink link : topicCloLinks.findAllForSyllabus(id)) {
            Long cloId = link.getClo().getId();
            if (allowedCloIds.contains(cloId)) {
                topicCloIds.computeIfAbsent(link.getTopic().getId(), key -> new ArrayList<>())
                        .add(cloId);
            }
        }

        List<SectionView> sectionViews =
                sections.findBySyllabus_IdOrderByOrderIndexAsc(id)
                        .stream()
                        .map(section -> new SectionView(
                                section.getId(),
                                section.getTitle(),
                                section.getOrderIndex(),
                                section.getMission(),

                                topics.findBySection_IdOrderByOrderIndexAsc(
                                                section.getId()
                                        )
                                        .stream()
                                        .map(topic -> new TopicView(
                                                topic.getId(),
                                                topic.getTitle(),
                                                topic.getOrderIndex(),
                                                List.copyOf(topicCloIds.getOrDefault(
                                                        topic.getId(), List.of()))
                                        ))
                                        .toList()
                        ))
                        .toList();

        List<CloView> cloViews =
                syllabusClos.stream()
                        .map(clo -> new CloView(
                                clo.getId(),
                                clo.getCode(),
                                clo.getDetails(),
                                clo.getOrderIndex()
                        ))
                        .toList();

        // Legacy Syllabus materials are not part of the Student programme view.
        // Per-topic learning links are now resolved from published linked Courses.
        List<MaterialView> materialViews = List.of();

        return new Detail(
                s.getId(),
                s.getCode(),
                s.getName(),
                s.getDescription(),
                s.getTeachingMethods(),
                s.getDegreeLevel(),
                s.getTimeAllocation(),
                s.getStudentResponsibilities(),
                s.getRequiredTools(),
                s.getScoringScale(),
                sectionViews,
                cloViews,
                materialViews
        );
    }
}
