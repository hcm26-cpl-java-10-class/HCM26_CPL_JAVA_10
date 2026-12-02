package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusRequests.InformationInput;
import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusRequests.SyllabusInput;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusResponses.Detail;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusResponses.InformationView;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusResponses.Summary;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusResponses.ValidationResult;
import com.example.starter_project_2025.system.syllabus.service.SyllabusService;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/syllabuses")
@RequiredArgsConstructor
public class SyllabusController {

    private final SyllabusService service;

    @GetMapping
    @PreAuthorize("hasAuthority('SYLLABUS_READ')")
    public List<Summary> list(
            @RequestParam(defaultValue = "") String search
    ) {
        return service.list(search);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('SYLLABUS_READ')")
    public Detail detail(@PathVariable Long id) {
        return service.get(id);
    }

    @GetMapping("/{id}/information")
    @PreAuthorize("hasAuthority('SYLLABUS_READ')")
    public InformationView getInformation(
            @PathVariable Long id
    ) {
        return service.getInformation(id);
    }

    @PutMapping("/{id}/information")
    @PreAuthorize("hasAuthority('SYLLABUS_UPDATE')")
    public InformationView updateInformation(
            @PathVariable Long id,
            @RequestBody InformationInput input
    ) {
        return service.updateInformation(id, input);
    }

    @GetMapping("/{id}/validate")
    @PreAuthorize("hasAuthority('SYLLABUS_READ')")
    public ValidationResult validate(@PathVariable Long id) {
        return service.validate(id);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('SYLLABUS_CREATE')")
    public Detail create(@RequestBody SyllabusInput input) {
        return service.create(input);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('SYLLABUS_UPDATE')")
    public Detail update(
            @PathVariable Long id,
            @RequestBody SyllabusInput input
    ) {
        return service.update(id, input);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('SYLLABUS_DELETE')")
    public ResponseEntity<Void> delete(
            @PathVariable Long id
    ) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
