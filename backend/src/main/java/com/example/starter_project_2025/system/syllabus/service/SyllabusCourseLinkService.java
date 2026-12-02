package com.example.starter_project_2025.system.syllabus.service;

import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.demo.course.CourseRepository;
import com.example.starter_project_2025.system.demo.course.CourseStatus;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.CourseCandidate;
import com.example.starter_project_2025.system.syllabus.entity.Syllabus;
import com.example.starter_project_2025.system.syllabus.enums.SyllabusStatus;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusCourseUsageRepository;
import com.example.starter_project_2025.system.syllabus.repository.SyllabusRepository;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Preserves the original source FK; manages additional associations without rewriting Course content. */
@Service
@RequiredArgsConstructor
public class SyllabusCourseLinkService {
    private final SyllabusRepository syllabuses;
    private final CourseRepository courses;
    private final SyllabusCourseUsageRepository usage;

    @Transactional(readOnly = true)
    public List<CourseCandidate> availableCourses(String search) {
        return usage.findAvailableCourses(search).stream()
                .map(c -> new CourseCandidate(c.getId(), c.getName(),
                        c.getStatus() == null ? "DRAFT" : c.getStatus().name(),
                        Boolean.TRUE.equals(c.getIsActive()), syllabusIds(c)))
                .toList();
    }

    public static List<Long> syllabusIds(Course course) {
        var ids = new java.util.LinkedHashSet<Long>();
        if (course.getSyllabus() != null) ids.add(course.getSyllabus().getId());
        course.getAdditionalSyllabuses().forEach(s -> ids.add(s.getId()));
        return List.copyOf(ids);
    }

    @Transactional
    public void link(Long syllabusId, Long courseId) {
        Syllabus syllabus = syllabuses.findById(syllabusId)
                .orElseThrow(() -> new ResourceNotFoundException("Syllabus not found"));
        if (syllabus.getStatus() != SyllabusStatus.PUBLISHED
                || !Boolean.TRUE.equals(syllabus.getIsActive())) {
            throw new ConflictException("Only Published and Active syllabuses can be assigned");
        }
        Course course = courses.findLockedForAssessment(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found"));
        if (syllabusIds(course).contains(syllabusId)) return;
        // Existing Course Manager can continue to use its single legacy association.
        if (course.getSyllabus() == null && course.getAdditionalSyllabuses().isEmpty()) course.setSyllabus(syllabus);
        else course.getAdditionalSyllabuses().add(syllabus);
        courses.save(course);
    }

    @Transactional
    public void unlink(Long syllabusId, Long courseId) {
        Course course = courses.findLockedForAssessment(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course not found"));
        if (course.getAdditionalSyllabuses().removeIf(s -> syllabusId.equals(s.getId()))) {
            clearMapping(course, syllabusId);
            courses.save(course);
            return;
        }
        if (course.getSyllabus() == null || !syllabusId.equals(course.getSyllabus().getId())) {
            throw new ConflictException("Course is not linked to this Syllabus");
        }
        if (course.getCourseType() == com.example.starter_project_2025.system.demo.course.CourseType.FROM_SYLLABUS) {
            throw new ConflictException("The source Syllabus cannot be removed from a generated Course");
        }
        if (course.getStatus() == CourseStatus.PUBLISHED) {
            throw new ConflictException("Unpublish the Course before removing its Syllabus");
        }
        clearMapping(course, syllabusId);
        course.setSyllabus(null);
        course.setSourceTopicScopeKey(null);
        course.setSourceTopicIds(null);
        courses.save(course);
    }
    private static void clearMapping(Course course, Long syllabusId) {
        course.getSyllabusTopicMappings().removeIf(m -> syllabusId.equals(m.getSyllabusId()));
        course.getReviewedSyllabusIds().remove(syllabusId);
    }
}
