package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.demo.department.DepartmentAuditLog;
import com.example.starter_project_2025.system.demo.department.DepartmentAuditRepository;
import com.example.starter_project_2025.system.rbac.location.LocationRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DepartmentAuditService {
    private final DepartmentAuditRepository repository;
    private final ObjectMapper objectMapper;
    private final LocationRepository locationRepository;

    public void record(Long departmentId, String code, String action, Object before, Object after) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String actor = authentication == null ? "system" : authentication.getName();
        repository.save(DepartmentAuditLog.builder()
                .departmentId(departmentId)
                .departmentCode(code)
                .action(action)
                .actor(actor)
                .beforeValue(serialize(before))
                .afterValue(serialize(after))
                .build());
    }

    public List<DepartmentAuditLog> history(Long departmentId) {
        return repository.findAllByDepartmentIdOrderByCreatedAtDesc(departmentId);
    }

    private String serialize(Object value) {
        if (value == null) return null;
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Không thể ghi lịch sử thay đổi Department.", exception);
        }
    }

    public Map<String, Object> snapshot(Department department) {
        String locationName = department.getLocationId() == null
                ? "Chưa gán"
                : locationRepository.findById(department.getLocationId())
                        .map(location -> location.getName())
                        .orElse("Không xác định");

        List<String> departmentPath = new ArrayList<>();
        Set<Long> visited = new HashSet<>();
        Department current = department;
        while (current != null && visited.add(current.getId())) {
            departmentPath.add(current.getName());
            current = current.getParent();
        }
        Collections.reverse(departmentPath);

        return Map.of(
                "id", department.getId(),
                "name", department.getName(),
                "position", locationName + " > " + String.join(" > ", departmentPath),
                "status", (department.getStatus() != null
                        ? department.getStatus()
                        : (Boolean.FALSE.equals(department.getIsActive())
                                ? DepartmentStatus.INACTIVE : DepartmentStatus.ACTIVE)).name()
        );
    }
}
