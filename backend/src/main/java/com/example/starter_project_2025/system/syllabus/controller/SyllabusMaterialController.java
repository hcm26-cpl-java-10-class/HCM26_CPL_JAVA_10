package com.example.starter_project_2025.system.syllabus.controller;

import com.example.starter_project_2025.system.syllabus.dto.request.SyllabusMaterialRequests.MaterialInput;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusMaterialResponses.MaterialView;
import com.example.starter_project_2025.system.syllabus.service.SyllabusMaterialService;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/syllabuses/{syllabusId}")
@RequiredArgsConstructor
public class SyllabusMaterialController {

    private final SyllabusMaterialService materialService;

    @GetMapping("/materials")
    @PreAuthorize("hasAuthority('SYLLABUS_READ')")
    public List<MaterialView> listMaterials(
            @PathVariable Long syllabusId
    ) {
        return materialService.list(syllabusId);
    }

    @PostMapping("/materials")
    @PreAuthorize("hasAuthority('SYLLABUS_CREATE')")
    public ResponseEntity<MaterialView> createMaterial(
            @PathVariable Long syllabusId,
            @RequestBody MaterialInput input
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(materialService.create(syllabusId, input));
    }

    @PutMapping("/materials/{materialId}")
    @PreAuthorize("hasAuthority('SYLLABUS_UPDATE')")
    public MaterialView updateMaterial(
            @PathVariable Long syllabusId,
            @PathVariable Long materialId,
            @RequestBody MaterialInput input
    ) {
        return materialService.update(
                syllabusId,
                materialId,
                input
        );
    }

    @DeleteMapping("/materials/{materialId}")
    @PreAuthorize("hasAuthority('SYLLABUS_DELETE')")
    public ResponseEntity<Void> deleteMaterial(
            @PathVariable Long syllabusId,
            @PathVariable Long materialId
    ) {
        materialService.delete(syllabusId, materialId);
        return ResponseEntity.noContent().build();
    }
}
