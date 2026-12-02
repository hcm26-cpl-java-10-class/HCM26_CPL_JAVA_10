package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusCoverageRequests;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCoverageResponses;
import com.example.starter_project_2025.system.syllabus.service.SyllabusCoverageService;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/syllabuses/{syllabusId}")
@RequiredArgsConstructor
public class SyllabusCoverageController {
    private final SyllabusCoverageService service;

    @GetMapping("/coverage")
    @PreAuthorize("hasAuthority('SYLLABUS_READ')")
    public SyllabusCoverageResponses.CoverageView get(@PathVariable Long syllabusId) {
        return service.get(syllabusId);
    }

    @PutMapping("/topics/{topicId}/clos")
    @PreAuthorize("hasAuthority('SYLLABUS_UPDATE')")
    public SyllabusCoverageResponses.CoverageView setTopicClos(
            @PathVariable Long syllabusId,
            @PathVariable Long topicId,
            @RequestBody SyllabusCoverageRequests.TopicLinkInput input) {
        return service.setTopicClos(syllabusId, topicId, input);
    }
}
