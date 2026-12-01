
package com.example.starter_project_2025.system.syllabus.service;

import com.example.starter_project_2025.exception.BusinessValidationException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.demo.course.CourseRepository;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusWorkflowResponses.ProgressCheck;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusWorkflowResponses.ProgressView;
import com.example.starter_project_2025.system.syllabus.entity.Syllabus;
import com.example.starter_project_2025.system.syllabus.entity.SyllabusSection;
import com.example.starter_project_2025.system.syllabus.enums.SyllabusStatus;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusCloRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusSectionRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusTopicRepository;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Transactional
public class SyllabusWorkflowService {

    private final SyllabusRepository syllabuses;
    private final CourseRepository courses;
    private final SyllabusSectionRepository sections;
    private final SyllabusTopicRepository topics;
    private final SyllabusCloRepository clos;

    private Syllabus find(Long id) {
        return syllabuses.findById(id)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Syllabus not found"
                        )
                );
    }

    private static boolean filled(String value) {
        return value != null && !value.isBlank();
    }

    private ProgressView calculate(Syllabus syllabus) {
        Long id = syllabus.getId();

        var sectionList =
                sections.findBySyllabus_IdOrderByOrderIndexAsc(id);

        boolean sectionsReady = !sectionList.isEmpty();
        boolean topicsReady = sectionsReady && sectionList.stream().allMatch(s -> topics.countBySection_Id(s.getId()) > 0);
        boolean missionsReady = sectionsReady && sectionList.stream().allMatch(s -> filled(s.getMission()));
        return calculate(syllabus, clos.countBySyllabus_Id(id) > 0, sectionsReady, topicsReady, missionsReady);
    }

    public record ListProgress(long sectionCount, ProgressView progress) {}

    /** Read catalog readiness in bulk. Reuse the exact same five publication checks. */
    @Transactional(readOnly = true)
    public Map<Long, ListProgress> listProgress(List<Syllabus> selected) {
        if (selected.isEmpty()) return Map.of();
        var ids = new HashSet<Long>();
        selected.forEach(s -> ids.add(s.getId()));
        var bySyllabus = new HashMap<Long,List<SyllabusSection>>();
        for (SyllabusSection section : sections.findAll()) {
            Long parent = section.getSyllabus().getId();
            if (ids.contains(parent)) bySyllabus.computeIfAbsent(parent,k -> new ArrayList<>()).add(section);
        }
        var withTopics = new HashSet<>(topics.sectionIdsWithTopics());
        var withClos = new HashSet<>(clos.syllabusIdsWithClos());
        var result = new HashMap<Long,ListProgress>();
        for (Syllabus s : selected) {
            var list = bySyllabus.getOrDefault(s.getId(),List.of());
            boolean hasSections = !list.isEmpty();
            var progress = calculate(s,withClos.contains(s.getId()),hasSections,
                    hasSections && list.stream().allMatch(sec -> withTopics.contains(sec.getId())),
                    hasSections && list.stream().allMatch(sec -> filled(sec.getMission())));
            result.put(s.getId(),new ListProgress(list.size(),progress));
        }
        return result;
    }

    private ProgressView calculate(Syllabus syllabus, boolean closReady, boolean sectionsReady,
                                   boolean topicsReady, boolean missionsReady) {
        Long id = syllabus.getId();
        boolean informationReady =
                filled(syllabus.getDescription())
                        && filled(syllabus.getTeachingMethods())
                        && filled(syllabus.getDegreeLevel())
                        && filled(syllabus.getTimeAllocation())
                        && filled(syllabus.getStudentResponsibilities())
                        && filled(syllabus.getRequiredTools())
                        && syllabus.getScoringScale() != null;

        List<ProgressCheck> checks = List.of(
                new ProgressCheck(
                        "information",
                        "General Information",
                        informationReady
                ),
                new ProgressCheck(
                        "clos",
                        "At least one CLO",
                        closReady
                ),
                new ProgressCheck(
                        "sections",
                        "At least one Section",
                        sectionsReady
                ),
                new ProgressCheck(
                        "topics",
                        "Every Section has a Topic",
                        topicsReady
                ),
                new ProgressCheck(
                        "missions",
                        "Every Section has a Mission",
                        missionsReady
                )
        );

        List<String> missing = new ArrayList<>();

        for (ProgressCheck check : checks) {
            if (!check.complete()) {
                missing.add(check.label());
            }
        }

        long completed = checks.stream()
                .filter(ProgressCheck::complete)
                .count();

        int percent = (int) Math.round(
                completed * 100.0 / checks.size()
        );

        SyllabusStatus status =
                syllabus.getStatus() == null
                        ? SyllabusStatus.DRAFT
                        : syllabus.getStatus();

        return new ProgressView(
                id,
                status,
                percent,
                missing.isEmpty(),
                checks,
                missing
        );
    }

    @Transactional(readOnly = true)
    public ProgressView progress(Long syllabusId) {
        return calculate(find(syllabusId));
    }

    public void requireDraft(Long syllabusId) {
        Syllabus syllabus = find(syllabusId);

        if (syllabus.getStatus() == SyllabusStatus.PUBLISHED) {
            throw new BusinessValidationException(
                    Map.of(
                            "status",
                            List.of(
                                    "Published Syllabus is read-only. "
                                            + "Return it to Draft before editing."
                            )
                    )
            );
        }
    }

    public ProgressView publish(Long syllabusId) {
        Syllabus syllabus = find(syllabusId);
        ProgressView current = calculate(syllabus);

        if (!current.canPublish()) {
            throw new BusinessValidationException(
                    Map.of("status", current.missing())
            );
        }

        syllabus.setStatus(SyllabusStatus.PUBLISHED);
        syllabuses.saveAndFlush(syllabus);

        return calculate(syllabus);
    }

    public ProgressView returnToDraft(Long syllabusId) {
        Syllabus syllabus = find(syllabusId);
        if (courses.existsBySyllabus_Id(syllabusId)) {
            throw new BusinessValidationException(
                    Map.of("status", List.of("Detach this Syllabus from its Courses before returning it to Draft"))
            );
        }

        syllabus.setStatus(SyllabusStatus.DRAFT);
        syllabuses.saveAndFlush(syllabus);

        return calculate(syllabus);
    }
}
