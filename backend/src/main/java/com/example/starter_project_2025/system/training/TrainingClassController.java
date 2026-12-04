package com.example.starter_project_2025.system.training;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.net.URI;
import java.util.List;

@RestController
@RequestMapping("/api/classes")
@RequiredArgsConstructor
@Validated
public class TrainingClassController {
    private final TrainingClassService service;
    private final ClassStatisticsService statistics;
    private final ClassReadinessService readiness;
    private final ClassCodeService classCodes;
    private final ClassHistoryService history;
    private final ClassOpeningApprovalService approval;

    @GetMapping("/{id}/approval")
    @PreAuthorize("hasAuthority('CLASS_READ')")
    public ClassOpeningApprovalService.View openingApproval(@PathVariable @Positive Long id) {
        return approval.get(id);
    }

    @PostMapping("/{id}/approval/request")
    @PreAuthorize("hasAuthority('CLASS_READ') and hasAuthority('CLASS_UPDATE')")
    public ClassOpeningApprovalService.View requestOpening(@PathVariable @Positive Long id) {
        return approval.request(id);
    }

    @PostMapping("/{id}/approval/decision")
    @PreAuthorize("hasAuthority('CLASS_READ')")
    public ClassOpeningApprovalService.View decideOpening(@PathVariable @Positive Long id,
            @Valid @RequestBody ClassOpeningApprovalService.Decision decision) {
        return approval.decide(id, decision);
    }

    @GetMapping("/{id}/history")
    @PreAuthorize("hasAuthority('CLASS_READ')")
    public org.springframework.data.domain.Page<ClassHistoryService.Entry> history(@PathVariable @Positive Long id,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "") String search, @RequestParam(required = false) ClassHistoryService.Action action) {
        return history.list(id, page, size, search, action);
    }

    @GetMapping("/readiness-alerts")
    @PreAuthorize("hasAuthority('CLASS_READ')")
    public List<ClassReadinessService.Alert> readinessAlerts() { return readiness.alerts(); }

    @GetMapping("/code-suggestion")
    @PreAuthorize("hasAuthority('CLASS_CREATE') and hasAuthority('PROGRAM_READ')")
    public ClassCodeService.Suggestion suggestCode(
            @RequestParam @NotBlank String site,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @NotBlank String traineeType,
            @RequestParam @Positive Long programId) {
        return classCodes.suggest(site, startDate, traineeType, programId);
    }

    @GetMapping("/{id}/readiness")
    @PreAuthorize("hasAuthority('CLASS_READ')")
    public ClassReadinessService.Readiness readiness(@PathVariable @Positive Long id) { return readiness.get(id); }

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('CLASS_READ')")
    public ClassStatisticsService.Statistics statistics() { return statistics.get(); }

    @GetMapping
    @PreAuthorize("hasAuthority('CLASS_READ')")
    public TrainingClassService.ClassPage list(
        @RequestParam(defaultValue = "0") int page,
        @RequestParam(defaultValue = "10") int size,
        @RequestParam(required = false) String search,
        @RequestParam(required = false) String status,
        @RequestParam(required = false) String program,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
        @RequestParam(defaultValue = "code") String sort,
        @RequestParam(defaultValue = "asc") String direction,
        @RequestParam(defaultValue = "true") boolean active) {
        return service.list(page, size, search, status, program, from, to, sort, direction, active);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('CLASS_READ')")
    public TrainingClassDTO get(@PathVariable @Positive Long id) { return service.get(id); }

    @PostMapping
    @PreAuthorize("hasAuthority('CLASS_CREATE')")
    public ResponseEntity<TrainingClassDTO> create(@Valid @RequestBody TrainingClassDTO input,
            @RequestParam(defaultValue = "false") boolean autoGenerateCode,
            @RequestParam(required = false) @Positive Long programId) {
        TrainingClassDTO result = autoGenerateCode ? classCodes.create(input, programId) : service.create(input);
        return ResponseEntity.created(URI.create("/api/classes/" + result.getId())).body(result);
    }

    @PostMapping("/import")
    @PreAuthorize("hasAuthority('CLASS_CREATE')")
    public List<TrainingClassDTO> importClasses(@RequestBody @NotEmpty @Size(max = 500) List<@NotNull @Valid TrainingClassDTO> input) {
        return service.importClasses(input);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('CLASS_UPDATE')")
    public TrainingClassDTO update(@PathVariable @Positive Long id, @Valid @RequestBody TrainingClassDTO input) {
        return service.update(id, input);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('CLASS_DELETE')")
    public ResponseEntity<Void> deactivate(@PathVariable @Positive Long id) {
        service.deactivate(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/restore")
    @PreAuthorize("hasAuthority('CLASS_UPDATE')")
    public TrainingClassDTO restore(@PathVariable @Positive Long id) { return service.restore(id); }
}
