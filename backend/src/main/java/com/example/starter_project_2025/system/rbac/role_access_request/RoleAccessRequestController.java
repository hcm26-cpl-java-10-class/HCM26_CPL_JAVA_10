package com.example.starter_project_2025.system.rbac.role_access_request;

import com.example.starter_project_2025.system.rbac.role_access_request.dto.CreateRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.RevokeRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.ReviewRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.RoleAccessOptionResponse;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.RoleAccessRequestResponse;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/role-requests")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Validated
@PreAuthorize("isAuthenticated()")
public class RoleAccessRequestController {

    RoleAccessRequestService service;

    @GetMapping
    public ResponseEntity<Page<RoleAccessRequestResponse>> getPage(
            @PageableDefault(size = 10, sort = "createdAt", direction = Sort.Direction.DESC)
            Pageable pageable,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) RoleAccessRequestStatus status,
            @RequestParam(required = false) Long roleId
    ) {
        return ResponseEntity.ok(service.getPage(pageable, search, status, roleId));
    }

    @GetMapping("/roles")
    public ResponseEntity<List<RoleAccessOptionResponse>> getRoles() {
        return ResponseEntity.ok(service.getRoles());
    }

    @GetMapping("/available-roles")
    public ResponseEntity<List<RoleAccessOptionResponse>> getAvailableRoles() {
        return ResponseEntity.ok(service.getAvailableRoles());
    }

    @GetMapping("/{id}")
    public ResponseEntity<RoleAccessRequestResponse> getById(@PathVariable Long id) {
        return ResponseEntity.ok(service.getById(id));
    }

    @PostMapping
    public ResponseEntity<RoleAccessRequestResponse> create(
            @Valid @RequestBody CreateRoleAccessRequestRequest request
    ) {
        return ResponseEntity.ok(service.create(request));
    }

    @PatchMapping("/{id}/approve")
    public ResponseEntity<RoleAccessRequestResponse> approve(
            @PathVariable Long id,
            @Valid @RequestBody ReviewRoleAccessRequestRequest request
    ) {
        return ResponseEntity.ok(service.approve(id, request));
    }

    @PatchMapping("/{id}/reject")
    public ResponseEntity<RoleAccessRequestResponse> reject(
            @PathVariable Long id,
            @Valid @RequestBody ReviewRoleAccessRequestRequest request
    ) {
        return ResponseEntity.ok(service.reject(id, request));
    }

    @PatchMapping("/{id}/revoke")
    public ResponseEntity<RoleAccessRequestResponse> revoke(
            @PathVariable Long id,
            @Valid @RequestBody RevokeRoleAccessRequestRequest request
    ) {
        return ResponseEntity.ok(service.revoke(id, request));
    }

    @PatchMapping("/{id}/cancel")
    public ResponseEntity<RoleAccessRequestResponse> cancel(@PathVariable Long id) {
        return ResponseEntity.ok(service.cancel(id));
    }
}
