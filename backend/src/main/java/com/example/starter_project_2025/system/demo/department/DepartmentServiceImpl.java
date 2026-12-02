package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.service.BaseCrudServiceImpl;
import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.base.crud.CrudAction;
import com.example.starter_project_2025.system.rbac.location.LocationRepository;
import com.example.starter_project_2025.system.rbac.location.Location;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;

@Service
@Transactional
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class DepartmentServiceImpl
        extends BaseCrudServiceImpl<
        Department, Long, DepartmentDTO, DepartmentFilter>
        implements DepartmentService {

    DepartmentRepository departmentRepository;
    DepartmentMapper departmentMapper;
    DepartmentAuditService departmentAuditService;
    UserRepository userRepository;
    LocationRepository locationRepository;

    @Override
    @Transactional
    public DepartmentDTO create(DepartmentDTO request) {
        DepartmentDTO created = super.create(request);
        departmentRepository.findById(created.getId()).ifPresent(department ->
                departmentAuditService.record(created.getId(), created.getCode(), "CREATE", null,
                        departmentAuditService.snapshot(department)));
        return created;
    }

    @Override
    @Transactional
    public DepartmentDTO update(Long id, DepartmentDTO request) {
        checkPermission(CrudAction.UPDATE);
        Department beforeEntity = departmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
        var before = departmentAuditService.snapshot(beforeEntity);
        DepartmentDTO updated = super.update(id, request);
        departmentRepository.findById(id).ifPresent(department ->
                departmentAuditService.record(id, updated.getCode(), "UPDATE", before,
                        departmentAuditService.snapshot(department)));
        return updated;
    }

    @Override
    @Transactional
    public void delete(Long id) {
        checkPermission(CrudAction.DELETE);
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
        var before = departmentAuditService.snapshot(department);
        super.delete(id);
        departmentAuditService.record(id, department.getCode(), "DELETE", before, null);
    }

    @Override
    protected BaseCrudRepository<Department, Long> getRepository() {
        return departmentRepository;
    }

    @Override
    protected BaseCrudMapper<Department, DepartmentDTO> getMapper() {
        return departmentMapper;
    }

    @Override
    protected String[] searchableFields() {
        return new String[]{"name", "code", "description"};
    }

    @Override
    protected void beforeCreate(
            Department department,
            DepartmentDTO request,
            ValidationContext ctx) {

        if (departmentRepository.existsByCodeIgnoreCase(
                request.getCode())) {
            ctx.add("code", "Department code already exists");
        }

        if (departmentRepository.existsByNameIgnoreCase(
                request.getName())) {
            ctx.add("name", "Department name already exists");
        }

        Department parent = resolveParent(request.getParentDepartmentId(), null, ctx);
        if (parent != null) {
            department.setParent(parent);
        }
        validateLocation(request.getLocationId(), ctx);
        validateSameLocation(parent, request.getLocationId(), ctx);
        department.setLocationId(request.getLocationId());
        DepartmentStatus status = request.getStatus();
        if (status == null) {
            status = Boolean.FALSE.equals(request.getIsActive())
                    ? DepartmentStatus.INACTIVE : DepartmentStatus.ACTIVE;
        }
        department.setStatus(status);
        department.setIsActive(status == DepartmentStatus.ACTIVE);
    }

    @Override
    protected void beforeUpdate(
            Department department,
            DepartmentDTO request,
            ValidationContext ctx) {
        DepartmentStatus previousStatus = department.getStatus() != null
                ? department.getStatus()
                : (Boolean.FALSE.equals(department.getIsActive()) ? DepartmentStatus.INACTIVE : DepartmentStatus.ACTIVE);
        boolean deactivating = request.getStatus() == DepartmentStatus.INACTIVE
                && previousStatus == DepartmentStatus.ACTIVE;

        if (request.getCode() != null
                && departmentRepository.existsByCodeIgnoreCaseAndIdNot(
                request.getCode(), department.getId())) {
            ctx.add("code", "Department code already exists");
        }

        if (request.getName() != null
                && departmentRepository.existsByNameIgnoreCaseAndIdNot(
                request.getName(), department.getId())) {
            ctx.add("name", "Department name already exists");
        }

        Long locationId = request.getLocationId() != null
                ? request.getLocationId() : department.getLocationId();
        Department parent = department.getParent();
        if (request.isParentDepartmentIdSpecified()) {
            parent = request.getParentDepartmentId() == null
                    ? null : resolveParent(request.getParentDepartmentId(), department.getId(), ctx);
            if (request.getParentDepartmentId() == null || parent != null) {
                department.setParent(parent);
            }
        }
        validateLocation(locationId, ctx);
        validateSameLocation(parent, locationId, ctx);
        if (request.getLocationId() != null
                && !Objects.equals(request.getLocationId(), department.getLocationId())
                && departmentRepository.findByParentId(department.getId()).stream()
                        .anyMatch(child -> !Objects.equals(child.getLocationId(), locationId))) {
            ctx.add("locationId", "Move child departments to the same location before moving this department");
        }
        if (request.getLocationId() != null) {
            department.setLocationId(locationId);
        }
        if (request.getStatus() != null) {
            department.setStatus(request.getStatus());
            department.setIsActive(request.getStatus() == DepartmentStatus.ACTIVE);
        } else if (request.getIsActive() != null) {
            department.setIsActive(request.getIsActive());
            department.setStatus(request.getIsActive()
                    ? DepartmentStatus.ACTIVE : DepartmentStatus.INACTIVE);
        }
        if (deactivating
                && departmentRepository.existsByParentIdAndStatus(department.getId(), DepartmentStatus.ACTIVE)) {
            ctx.add("status", "Cannot deactivate a department with active child departments");
        }
    }

    @Override
    protected void beforeDelete(Department department) {
        if (!departmentRepository.findByParentId(department.getId()).isEmpty()) {
            throw new BadRequestException("Cannot delete a department with child departments");
        }
        var members = userRepository.findAllByDepartments_Id(department.getId());
        members.forEach(member -> member.getDepartments().remove(department));
        userRepository.saveAll(members);
    }

    @Transactional(readOnly = true)
    public List<DepartmentDTO> getDepartmentTree() {
        checkPermission(CrudAction.READ);
        return departmentRepository.findByParentIsNull().stream()
                .map(departmentMapper::toResponse)
                .toList();
    }

    private Department resolveParent(Long parentId, Long currentId, ValidationContext ctx) {
        if (parentId == null) return null;
        if (Objects.equals(parentId, currentId)) {
            ctx.add("parentDepartmentId", "A department cannot be its own parent");
            return null;
        }
        Department parent = departmentRepository.findById(parentId).orElse(null);
        if (parent == null) {
            ctx.add("parentDepartmentId", "Parent department does not exist");
            return null;
        }
        Long ancestorId = parent.getId();
        while (ancestorId != null && currentId != null) {
            if (Objects.equals(ancestorId, currentId)) {
                ctx.add("parentDepartmentId", "Parent department cannot be a descendant");
                return null;
            }
            Department ancestor = departmentRepository.findById(ancestorId).orElse(null);
            ancestorId = ancestor == null || ancestor.getParent() == null
                    ? null : ancestor.getParent().getId();
        }
        return parent;
    }

    private void validateLocation(Long locationId, ValidationContext ctx) {
        if (locationId == null) return;
        Location location = locationRepository.findById(locationId).orElse(null);
        if (location == null) {
            ctx.add("locationId", "Location does not exist");
        } else if (location.getParentId() == null) {
            ctx.add("locationId", "Departments must be assigned to a child location");
        } else if (location.getStatus() != null && !"ACTIVE".equalsIgnoreCase(location.getStatus().name())) {
            ctx.add("locationId", "Cannot assign a department to an inactive location");
        }
    }

    private void validateSameLocation(Department parent, Long locationId, ValidationContext ctx) {
        if (parent != null && locationId != null && !Objects.equals(parent.getLocationId(), locationId)) {
            ctx.add("parentDepartmentId", "Parent and child departments must share a location");
        }
    }
}
