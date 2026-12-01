package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusRequests.TopicInput;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusResponses.Detail;
import com.example.starter_project_2025.system.syllabus.service.SyllabusService;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/syllabuses")
@RequiredArgsConstructor
public class SyllabusTopicController {

    private final SyllabusService service;

    @PostMapping("/{id}/sections/{sectionId}/topics")
    @PreAuthorize("hasAuthority('SYLLABUS_CREATE')")
    public Detail addTopic(
            @PathVariable Long id,
            @PathVariable Long sectionId,
            @RequestBody TopicInput input
    ) {
        return service.createTopic(id, sectionId, input);
    }

    @PutMapping("/{id}/sections/{sectionId}/topics/{topicId}")
    @PreAuthorize("hasAuthority('SYLLABUS_UPDATE')")
    public Detail editTopic(
            @PathVariable Long id,
            @PathVariable Long sectionId,
            @PathVariable Long topicId,
            @RequestBody TopicInput input
    ) {
        return service.updateTopic(
                id,
                sectionId,
                topicId,
                input
        );
    }

    @DeleteMapping("/{id}/sections/{sectionId}/topics/{topicId}")
    @PreAuthorize("hasAuthority('SYLLABUS_DELETE')")
    public ResponseEntity<Void> deleteTopic(
            @PathVariable Long id,
            @PathVariable Long sectionId,
            @PathVariable Long topicId
    ) {
        service.deleteTopic(id, sectionId, topicId);
        return ResponseEntity.noContent().build();
    }
}
