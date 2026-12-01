package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusCloRequests;
import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusCloRequests.CloInput;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCloResponses.CloView;
import com.example.starter_project_2025.system.syllabus.service.SyllabusCloService;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/syllabuses/{syllabusId}")
@RequiredArgsConstructor
public class SyllabusCloController {

    private final SyllabusCloService cloService;

    @GetMapping("/clos")
    @PreAuthorize("hasAuthority('SYLLABUS_READ')")
    public List<CloView> listClos(
            @PathVariable Long syllabusId
    ) {
        return cloService.list(syllabusId);
    }

    @PostMapping("/clos")
    @PreAuthorize("hasAuthority('SYLLABUS_CREATE')")
    public ResponseEntity<CloView> createClo(
            @PathVariable Long syllabusId,
            @RequestBody CloInput input
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(cloService.create(syllabusId, input));
    }

    @PostMapping("/clos/bulk")
    @PreAuthorize("hasAuthority('SYLLABUS_CREATE')")
    public ResponseEntity<List<CloView>> bulkCreateClos(
            @PathVariable Long syllabusId,
            @RequestBody SyllabusCloRequests.BulkCloInput input
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(cloService.createBulk(syllabusId, input));
    }

    @PutMapping("/clos/{cloId}")
    @PreAuthorize("hasAuthority('SYLLABUS_UPDATE')")
    public CloView updateClo(
            @PathVariable Long syllabusId,
            @PathVariable Long cloId,
            @RequestBody CloInput input
    ) {
        return cloService.update(syllabusId, cloId, input);
    }

    @DeleteMapping("/clos/{cloId}")
    @PreAuthorize("hasAuthority('SYLLABUS_DELETE')")
    public ResponseEntity<Void> deleteClo(
            @PathVariable Long syllabusId,
            @PathVariable Long cloId
    ) {
        cloService.delete(syllabusId, cloId);
        return ResponseEntity.noContent().build();
    }
}
