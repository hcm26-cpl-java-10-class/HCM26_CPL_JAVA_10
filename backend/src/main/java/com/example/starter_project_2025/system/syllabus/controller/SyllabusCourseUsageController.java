package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusCourseUsageRequests;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.CourseCandidate;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.UsageRow;
import com.example.starter_project_2025.system.syllabus.service.SyllabusCourseLinkService;
import com.example.starter_project_2025.system.syllabus.service.SyllabusCourseUsageService;
import com.example.starter_project_2025.system.syllabus.service.SyllabusTopicLessonMappingService;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** HTTP-only endpoint; SQL and grouping live in Repository + Service. */
@RestController
@RequestMapping("/api/syllabuses/course-usage")
@RequiredArgsConstructor
public class SyllabusCourseUsageController {
    private final SyllabusCourseUsageService service;
    private final SyllabusCourseLinkService links;
    private final SyllabusTopicLessonMappingService mappings;

    @GetMapping("/{syllabusId}/courses/{courseId}/mapping")
    @PreAuthorize("hasAuthority('SYLLABUS_READ') and hasAuthority('COURSE_READ') and hasAuthority('COURSE_UPDATE')")
    public SyllabusCourseUsageResponses.MappingPreview mapping(@PathVariable Long syllabusId, @PathVariable Long courseId) {
        return mappings.preview(syllabusId, courseId);
    }

    @PutMapping("/{syllabusId}/courses/{courseId}/mapping")
    @PreAuthorize("hasAuthority('SYLLABUS_READ') and hasAuthority('COURSE_READ') and hasAuthority('COURSE_UPDATE')")
    public void saveMapping(@PathVariable Long syllabusId, @PathVariable Long courseId,
            @RequestBody SyllabusCourseUsageRequests.MappingRequest request) {
        mappings.save(syllabusId, courseId, request);
    }

    @PostMapping("/{syllabusId}/courses/{courseId}/mapping/suggest")
    @PreAuthorize("hasAuthority('SYLLABUS_READ') and hasAuthority('COURSE_READ') and hasAuthority('COURSE_UPDATE')")
    public List<SyllabusCourseUsageResponses.MappingPair> suggestMapping(@PathVariable Long syllabusId, @PathVariable Long courseId) {
        return mappings.suggest(syllabusId, courseId);
    }

    @GetMapping
    @PreAuthorize("hasAuthority('SYLLABUS_READ') and hasAuthority('COURSE_READ')")
    public List<UsageRow> listUsage() {
        return service.listUsage();
    }

    @GetMapping("/available-courses")
    @PreAuthorize("hasAuthority('SYLLABUS_READ') and hasAuthority('COURSE_READ') and hasAuthority('COURSE_UPDATE')")
    public List<CourseCandidate> availableCourses(@RequestParam(defaultValue = "") String search) {
        return links.availableCourses(search);
    }

    @PutMapping("/{syllabusId}/courses/{courseId}")
    @PreAuthorize("hasAuthority('SYLLABUS_READ') and hasAuthority('COURSE_UPDATE')")
    public void link(@PathVariable Long syllabusId, @PathVariable Long courseId) {
        links.link(syllabusId, courseId);
    }

    @DeleteMapping("/{syllabusId}/courses/{courseId}")
    @PreAuthorize("hasAuthority('SYLLABUS_READ') and hasAuthority('COURSE_UPDATE')")
    public void unlink(@PathVariable Long syllabusId, @PathVariable Long courseId) {
        links.unlink(syllabusId, courseId);
    }
}
