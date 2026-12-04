package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.service.BaseCrudService;
import com.example.starter_project_2025.base.dataio.importer.result.ImportResult;
import com.example.starter_project_2025.system.rbac.location.LocationTreeDTO;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.web.multipart.MultipartFile;

import java.util.Collection;
import java.util.List;

public interface DepartmentService
        extends BaseCrudService<Long, DepartmentDTO, DepartmentFilter> {

    Department requireAccessibleDepartment(Long departmentId);

    Department requireAccessibleDepartment(Long departmentId, Long tenantId);

    List<Department> findDepartmentsForTenant(Collection<Long> ids, Long tenantId);

    List<Department> findAllForCurrentScope();

    List<DepartmentTenantOption> getTenantOptions();

    List<LocationTreeDTO> getLocationTree();

    Page<DepartmentUserDTO> getDepartmentUsers(
            Long departmentId,
            String roleName,
            String search,
            Pageable pageable
    );

    List<String> getDepartmentUserRoles(Long departmentId);

    Page<DepartmentMemberDTO> getActiveStudentMembers(
            Long departmentId,
            String search,
            Pageable pageable
    );

    Page<DepartmentMemberDTO> getAssignableStudents(
            Long departmentId,
            String search,
            Pageable pageable
    );

    Page<DepartmentUserDTO> getAssignableUsers(
            Long departmentId,
            String search,
            Pageable pageable
    );

    void assignUser(Long departmentId, Long userId);

    void removeUser(Long departmentId, Long userId);

    ImportResult importDepartments(MultipartFile file);
}