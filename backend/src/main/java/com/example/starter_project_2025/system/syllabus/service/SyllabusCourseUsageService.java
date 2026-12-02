package com.example.starter_project_2025.system.syllabus.service;

import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.CourseLink;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.UsageRow;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusCourseUsageRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusRepository;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/** Read-only Course Usage report; response structure and ordering are unchanged. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SyllabusCourseUsageService {
    private final SyllabusRepository syllabuses;
    private final SyllabusCourseUsageRepository usageRepository;

    public List<UsageRow> listUsage() {
        // Fetch join avoids a separate query for every Course.syllabus.
        List<Course> linked = usageRepository.findLinkedCoursesOrderedByName();

        Map<Long, List<CourseLink>> bySyllabus = new LinkedHashMap<>();
        for (Course course : linked) {
            for (Long id : SyllabusCourseLinkService.syllabusIds(course)) {
                boolean primary = course.getSyllabus() != null && id.equals(course.getSyllabus().getId());
                boolean canUnlink = !primary || (course.getStatus() != com.example.starter_project_2025.system.demo.course.CourseStatus.PUBLISHED
                        && course.getCourseType() != com.example.starter_project_2025.system.demo.course.CourseType.FROM_SYLLABUS);
                bySyllabus.computeIfAbsent(id, ignored -> new ArrayList<>()).add(new CourseLink(
                        course.getId(), course.getName(), course.getStatus() == null ? "DRAFT" : course.getStatus().name(),
                        Boolean.TRUE.equals(course.getIsActive()), primary, canUnlink));
            }
        }

        // Include Syllabuses without any Course so the user can find unused ones.
        return syllabuses.search("").stream().map(s -> {
            List<CourseLink> courses = List.copyOf(
                    bySyllabus.getOrDefault(s.getId(), List.of())
            );
            return new UsageRow(
                    s.getId(),
                    s.getCode(),
                    s.getName(),
                    s.getStatus() == null ? "DRAFT" : s.getStatus().name(),
                    Boolean.TRUE.equals(s.getIsActive()),
                    courses.size(),
                    courses
            );
        }).toList();
    }
}
