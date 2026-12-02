package com.example.starter_project_2025.system.management.studenttransfer;

import com.example.starter_project_2025.security.UserPrincipal;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/student-transfers")
@RequiredArgsConstructor
public class StudentTransferController {
    private final StudentTransferService service;

    @GetMapping
    @PreAuthorize("hasAuthority('STUDENT_TRANSFER_READ') or hasAuthority('STUDENT_TRANSFER_UPDATE')")
    public Page<StudentTransferDTO> search(
            @RequestParam(required = false) StudentTransfer.Status status,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return service.search(status, search, page, size);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('STUDENT_TRANSFER_CREATE')")
    public StudentTransferDTO create(
            @Valid @RequestBody StudentTransferRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return service.create(request, principal);
    }

    @PostMapping("/bulk")
    @PreAuthorize("hasAuthority('STUDENT_TRANSFER_CREATE')")
    public List<StudentTransferDTO> bulkCreate(
            @Valid @RequestBody StudentTransferRequest.Bulk request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return service.bulkCreate(request, principal);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAuthority('STUDENT_TRANSFER_UPDATE')")
    public StudentTransferDTO approve(
            @PathVariable Long id,
            @RequestBody(required = false) StudentTransferDecisionRequest decision,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return service.approve(id, decision, principal);
    }

    @PostMapping("/{id}/validate")
    @PreAuthorize("hasAuthority('STUDENT_TRANSFER_UPDATE')")
    public StudentTransferValidationDTO validate(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return service.validate(id, principal);
    }

    @GetMapping("/{id}/history")
    @PreAuthorize("hasAuthority('STUDENT_TRANSFER_READ') or hasAuthority('STUDENT_TRANSFER_UPDATE')")
    public List<StudentTransferHistoryDTO> history(@PathVariable Long id) {
        return service.history(id);
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("hasAuthority('STUDENT_TRANSFER_UPDATE')")
    public StudentTransferDTO reject(
            @PathVariable Long id,
            @RequestBody(required = false) StudentTransferDecisionRequest decision,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return service.reject(id, decision, principal);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('STUDENT_TRANSFER_UPDATE')")
    public StudentTransferDTO cancel(
            @PathVariable Long id,
            @RequestBody(required = false) StudentTransferDecisionRequest decision,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return service.cancel(id, decision, principal);
    }
}
