package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.demo.department.DepartmentRepository;
import com.example.starter_project_2025.system.demo.department.DepartmentAuditLog;
import com.example.starter_project_2025.system.rbac.location.Location;
import com.example.starter_project_2025.system.rbac.location.LocationRepository;
import com.example.starter_project_2025.system.rbac.location.LocationStatus;
import com.example.starter_project_2025.system.demo.department.DepartmentLocationMovePreview;
import com.example.starter_project_2025.system.demo.department.DepartmentLocationMoveRequest;
import com.example.starter_project_2025.system.demo.department.DepartmentImpactResponse;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@RequiredArgsConstructor
public class DepartmentManagementService {
    private final DepartmentRepository departmentRepository;
    private final UserRepository userRepository;
    private final DepartmentAuditService auditService;
    private final LocationRepository locationRepository;

    @Transactional(readOnly = true)
    public DepartmentImpactResponse impact(Long id) {
        requireReadPermission();
        Department department = departmentRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phòng ban."));
        List<DepartmentImpactResponse.RelatedDepartment> descendants = new ArrayList<>();
        collectDescendants(id, new HashSet<>(), descendants);
        List<DepartmentImpactResponse.RelatedMember> members = userRepository.findAllByDepartments_Id(id).stream()
                .map(this::toRelatedMember)
                .toList();
        return DepartmentImpactResponse.builder()
                .departmentId(id)
                .departmentCode(department.getCode())
                .departmentName(department.getName())
                .descendants(descendants)
                .members(members)
                .build();
    }

    @Transactional(readOnly = true)
    public List<DepartmentAuditLog> history(Long id) {
        requireReadPermission();
        if (!departmentRepository.existsById(id)) {
            throw new IllegalArgumentException("Không tìm thấy phòng ban.");
        }
        return auditService.history(id);
    }

    @Transactional(readOnly = true)
    public DepartmentLocationMovePreview previewLocationMove(DepartmentLocationMoveRequest request) {
        requireReadPermission();
        List<Department> departments = validateMoveRequest(request);
        Location target = getTargetLocation(request.targetLocationId());
        Map<Long, String> locationNames = new HashMap<>();
        locationRepository.findAll().forEach(location -> locationNames.put(location.getId(), location.getName()));
        return DepartmentLocationMovePreview.builder()
                .targetLocationName(target.getName())
                .departments(departments.stream().map(department ->
                        DepartmentLocationMovePreview.DepartmentMoveItem.builder()
                                .id(department.getId())
                                .code(department.getCode())
                                .name(department.getName())
                                .sourceLocationName(locationNames.getOrDefault(department.getLocationId(), "Chưa gán"))
                                .memberCount(userRepository.findAllByDepartments_Id(department.getId()).size())
                                .childCount(departmentRepository.findByParentId(department.getId()).size())
                                .build()).toList())
                .build();
    }

    @Transactional
    public int moveDepartments(DepartmentLocationMoveRequest request) {
        requireUpdatePermission();
        List<Department> departments = validateMoveRequest(request);
        Location target = getTargetLocation(request.targetLocationId());
        Set<Long> selectedIds = departments.stream().map(Department::getId).collect(java.util.stream.Collectors.toSet());
        for (Department department : departments) {
            Department parent = department.getParent();
            if (parent != null && !Objects.equals(parent.getLocationId(), target.getId())
                    && !selectedIds.contains(parent.getId())) {
                throw new IllegalArgumentException("Move the parent department with its child departments.");
            }
            boolean hasUnselectedChildAtAnotherLocation = departmentRepository.findByParentId(department.getId())
                    .stream()
                    .anyMatch(child -> !Objects.equals(child.getLocationId(), target.getId())
                            && !selectedIds.contains(child.getId()));
            if (hasUnselectedChildAtAnotherLocation) {
                throw new IllegalArgumentException("Move child departments with their parent department.");
            }
        }
        int movedCount = 0;
        for (Department department : departments) {
            if (Objects.equals(department.getLocationId(), target.getId())) continue;
            Map<String, Object> before = auditService.snapshot(department);
            department.setLocationId(target.getId());
            Department saved = departmentRepository.save(department);
            auditService.record(saved.getId(), saved.getCode(), "LOCATION_MOVE",
                    before, auditService.snapshot(saved));
            movedCount++;
        }
        return movedCount;
    }

    private List<Department> validateMoveRequest(DepartmentLocationMoveRequest request) {
        if (request == null || request.departmentIds() == null || request.departmentIds().isEmpty())
            throw new IllegalArgumentException("Hãy chọn ít nhất một phòng ban.");
        Set<Long> uniqueIds = new LinkedHashSet<>(request.departmentIds());
        if (uniqueIds.contains(null))
            throw new IllegalArgumentException("Danh sách phòng ban có mã không hợp lệ.");
        List<Department> departments = departmentRepository.findAllById(uniqueIds);
        if (departments.size() != uniqueIds.size())
            throw new IllegalArgumentException("Một hoặc nhiều phòng ban không còn tồn tại. Hãy tải lại danh sách.");
        return departments;
    }

    private Location getTargetLocation(Long locationId) {
        if (locationId == null) throw new IllegalArgumentException("Hãy chọn Location đích.");
        Location location = locationRepository.findById(locationId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy Location đích."));
        if (location.getStatus() != LocationStatus.ACTIVE)
            throw new IllegalArgumentException("Không thể chuyển phòng ban đến Location đã ngừng hoạt động.");
        if (location.getParentId() == null)
            throw new IllegalArgumentException("Chỉ có thể chuyển phòng ban đến địa điểm con.");
        return location;
    }

    private void collectDescendants(Long parentId, Set<Long> visited,
                                    List<DepartmentImpactResponse.RelatedDepartment> result) {
        for (Department child : departmentRepository.findByParentId(parentId)) {
            if (!visited.add(child.getId())) continue;
            result.add(DepartmentImpactResponse.RelatedDepartment.builder()
                    .id(child.getId()).code(child.getCode()).name(child.getName())
                    .status(child.getStatus() == null ? null : child.getStatus().name()).build());
            collectDescendants(child.getId(), visited, result);
        }
    }

    private DepartmentImpactResponse.RelatedMember toRelatedMember(User user) {
        return DepartmentImpactResponse.RelatedMember.builder()
                .id(user.getId())
                .name(user.getFullName())
                .email(user.getEmail())
                .build();
    }

    private void requireReadPermission() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || authentication.getAuthorities().stream()
                .noneMatch(authority -> authority.getAuthority().equals("DEPARTMENT_READ"))) {
            throw new AccessDeniedException("Thiếu quyền DEPARTMENT_READ");
        }
    }

    private void requireUpdatePermission() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || authentication.getAuthorities().stream()
                .noneMatch(authority -> authority.getAuthority().equals("DEPARTMENT_UPDATE"))) {
            throw new AccessDeniedException("Thiếu quyền DEPARTMENT_UPDATE");
        }
    }
}
