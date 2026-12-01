package com.example.starter_project_2025.system.rbac.role_access_request;

import com.example.starter_project_2025.system.rbac.role_access_request.dto.CreateRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.RevokeRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.ReviewRoleAccessRequestRequest;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.RoleAccessOptionResponse;
import com.example.starter_project_2025.system.rbac.role_access_request.dto.RoleAccessRequestResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;

public interface RoleAccessRequestService {

    Page<RoleAccessRequestResponse> getPage(
            Pageable pageable,
            String search,
            RoleAccessRequestStatus status,
            Long roleId
    );

    RoleAccessRequestResponse getById(Long id);

    List<RoleAccessOptionResponse> getRoles();

    List<RoleAccessOptionResponse> getAvailableRoles();

    RoleAccessRequestResponse create(CreateRoleAccessRequestRequest request);

    RoleAccessRequestResponse approve(Long id, ReviewRoleAccessRequestRequest request);

    RoleAccessRequestResponse reject(Long id, ReviewRoleAccessRequestRequest request);

    RoleAccessRequestResponse revoke(Long id, RevokeRoleAccessRequestRequest request);

    RoleAccessRequestResponse cancel(Long id);
}
