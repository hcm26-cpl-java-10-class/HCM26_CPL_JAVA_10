package com.example.starter_project_2025.system.rbac.role_delegation;

import com.example.starter_project_2025.system.rbac.role_delegation.dto.CreateRoleDelegationRequest;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RevokeRoleDelegationRequest;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RoleDelegationOptionsResponse;
import com.example.starter_project_2025.system.rbac.role_delegation.dto.RoleDelegationResponse;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface RoleDelegationService {

    Page<RoleDelegationResponse> getPage(
            Pageable pageable,
            String search,
            RoleDelegationStatus status,
            Long roleId
    );

    RoleDelegationResponse getById(Long id);

    RoleDelegationOptionsResponse getOptions();

    RoleDelegationResponse create(CreateRoleDelegationRequest request);

    RoleDelegationResponse revoke(Long id, RevokeRoleDelegationRequest request);

    void processDueDelegations();
}
