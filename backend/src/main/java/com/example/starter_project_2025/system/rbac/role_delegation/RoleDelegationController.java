package com.example.starter_project_2025.system.rbac.role_delegation;

import com.example.starter_project_2025.system.rbac.role_delegation.dto.CreateRoleDelegationRequest;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RevokeRoleDelegationRequest;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RoleDelegationOptionsResponse;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RoleDelegationResponse;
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

@RestController
@RequestMapping("/api/role-delegations")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@Validated
@PreAuthorize("isAuthenticated()")
public class RoleDelegationController {

    RoleDelegationService service;

    @GetMapping
    public ResponseEntity<ApiResponse<Page<RoleDelegationResponse>>> getPage(
            @PageableDefault(size = 10, sort = "createdAt", direction = Sort.Direction.DESC)
            Pageable pageable,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) RoleDelegationStatus status,
            @RequestParam(required = false) Long roleId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                service.getPage(pageable, search, status, roleId)
        ));
    }

    @GetMapping("/options")
    public ResponseEntity<ApiResponse<RoleDelegationOptionsResponse>> getOptions() {
        return ResponseEntity.ok(ApiResponse.success(service.getOptions()));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<RoleDelegationResponse>> getById(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(service.getById(id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<RoleDelegationResponse>> create(
            @Valid @RequestBody CreateRoleDelegationRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(service.create(request)));
    }

    @PatchMapping("/{id}/revoke")
    public ResponseEntity<ApiResponse<RoleDelegationResponse>> revoke(
            @PathVariable Long id,
            @Valid @RequestBody RevokeRoleDelegationRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(service.revoke(id, request)));
    }
}
