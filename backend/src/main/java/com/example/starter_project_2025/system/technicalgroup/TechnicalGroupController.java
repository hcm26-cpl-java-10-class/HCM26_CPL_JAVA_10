package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.crud.controller.BaseCrudDataIoController;
import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.dto.OnCreate;
import com.example.starter_project_2025.base.crud.dto.OnUpdate;
import com.example.starter_project_2025.base.crud.service.BaseCrudService;
import com.example.starter_project_2025.base.dataio.common.FileFormat;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.List;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/technical-groups")
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Tag(name = "Technical Group Management", description = "APIs for managing technical groups")
public class TechnicalGroupController
        extends BaseCrudDataIoController<TechnicalGroup, Long, TechnicalGroupDTO, TechnicalGroupFilter> {

    TechnicalGroupService technicalGroupService;
    TechnicalGroupRepository technicalGroupRepository;

    @Override
    protected BaseCrudService<Long, TechnicalGroupDTO, TechnicalGroupFilter> getService() {
        return technicalGroupService;
    }

    @Override
    protected BaseCrudRepository<TechnicalGroup, Long> getRepository() {
        return technicalGroupRepository;
    }

    @Override
    protected Class<TechnicalGroup> getEntityClass() {
        return TechnicalGroup.class;
    }

    @Override
    @GetMapping
    @PreAuthorize("hasAuthority('TECHNICAL_GROUP_READ')")
    public ResponseEntity<Page<TechnicalGroupDTO>> getAll(
            @PageableDefault Pageable pageable,
            @RequestParam(required = false) String search,
            @ModelAttribute TechnicalGroupFilter filter
    ) {
        return super.getAll(pageable, search, filter);
    }

    @GetMapping("/active")
    @PreAuthorize("hasAnyAuthority('TECHNICAL_GROUP_READ', 'SUBJECT_READ', 'PROGRAM_READ')")
    @Operation(summary = "Get active technical groups", description = "Get list of active technical groups ordered by display order")
    public ResponseEntity<List<TechnicalGroupDTO>> getActiveGroups() {
        return ResponseEntity.ok(technicalGroupService.getActiveGroups());
    }

    @Override
    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('TECHNICAL_GROUP_READ')")
    public ResponseEntity<TechnicalGroupDTO> getById(@PathVariable Long id) {
        return super.getById(id);
    }

    @Override
    @PostMapping
    @PreAuthorize("hasAuthority('TECHNICAL_GROUP_CREATE')")
    public ResponseEntity<TechnicalGroupDTO> create(
            @Validated(OnCreate.class) @RequestBody TechnicalGroupDTO request
    ) {
        return super.create(request);
    }

    @Override
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('TECHNICAL_GROUP_UPDATE')")
    public ResponseEntity<TechnicalGroupDTO> update(
            @PathVariable Long id,
            @Validated(OnUpdate.class) @RequestBody TechnicalGroupDTO request
    ) {
        return super.update(id, request);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('TECHNICAL_GROUP_UPDATE')")
    @Operation(summary = "Change technical group status (Active / Inactive)")
    public ResponseEntity<TechnicalGroupDTO> changeStatus(
            @PathVariable Long id,
            @RequestParam Boolean active
    ) {
        return ResponseEntity.ok(technicalGroupService.changeStatus(id, active));
    }

    @GetMapping("/{id}/is-referenced")
    @PreAuthorize("hasAuthority('TECHNICAL_GROUP_READ')")
    @Operation(summary = "Check if technical group is referenced by topics or training programs")
    public ResponseEntity<Boolean> isReferenced(@PathVariable Long id) {
        return ResponseEntity.ok(technicalGroupService.isReferenced(id));
    }

    @Override
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('TECHNICAL_GROUP_DELETE')")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        return super.delete(id);
    }

    @Override
    @GetMapping("/export")
    @PreAuthorize("hasAuthority('TECHNICAL_GROUP_READ')")
    public void exportFile(
            @RequestParam(defaultValue = "EXCEL") FileFormat format,
            HttpServletResponse response
    ) throws IOException {
        super.exportFile(format, response);
    }
}
