package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusRequests.BulkSectionInput;
import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusRequests.SectionInput;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusResponses.Detail;
import com.example.starter_project_2025.system.syllabus.service.SyllabusService;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/syllabuses")
@RequiredArgsConstructor
public class SyllabusSectionController {

    private final SyllabusService service;

    @PostMapping("/{id}/sections")
    @PreAuthorize("hasAuthority('SYLLABUS_CREATE')")
    public Detail addSection(
            @PathVariable Long id,
            @RequestBody SectionInput input
    ) {
        return service.createSection(id, input);
    }

    @PostMapping("/{id}/sections/bulk")
    @PreAuthorize("hasAuthority('SYLLABUS_CREATE')")
    public Detail bulk(
            @PathVariable Long id,
            @RequestBody BulkSectionInput input
    ) {
        return service.bulkCreateSections(id, input);
    }

    @PutMapping("/{id}/sections/{sectionId}")
    @PreAuthorize("hasAuthority('SYLLABUS_UPDATE')")
    public Detail editSection(
            @PathVariable Long id,
            @PathVariable Long sectionId,
            @RequestBody SectionInput input
    ) {
        return service.updateSection(id, sectionId, input);
    }

    @DeleteMapping("/{id}/sections/{sectionId}")
    @PreAuthorize("hasAuthority('SYLLABUS_DELETE')")
    public ResponseEntity<Void> deleteSection(
            @PathVariable Long id,
            @PathVariable Long sectionId
    ) {
        service.deleteSection(id, sectionId);
        return ResponseEntity.noContent().build();
    }
}
