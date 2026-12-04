package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.security.UserPrincipal;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DepartmentOutboxService {

    private final DepartmentOutboxRepository repository;
    private final ObjectMapper objectMapper;

    @Transactional
    public void record(Department department, String eventType, long eventVersion) {
        String eventKey = "DEPARTMENT:" + department.getId() + ":" + eventType + ":" + eventVersion;
        if (repository.existsByEventKey(eventKey)) {
            return;
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("departmentId", department.getId());
        payload.put("eventType", eventType);
        payload.put("version", eventVersion);
        payload.put("name", department.getName());
        payload.put("code", department.getCode());
        payload.put("description", department.getDescription());
        payload.put("tenantId", department.getTenant() == null ? null : department.getTenant().getId());
        payload.put("locationId", department.getLocation() == null ? null : department.getLocation().getId());
        payload.put("isActive", department.getIsActive());
        payload.put("actorId", currentActorId());
        payload.put("occurredAt", Instant.now());

        try {
            repository.save(DepartmentOutboxEvent.pending(
                    department.getId(),
                    eventType,
                    eventKey,
                    objectMapper.writeValueAsString(payload),
                    Instant.now()
            ));
        } catch (JsonProcessingException exception) {
            throw new IllegalStateException("Could not serialize Department outbox event.", exception);
        }
    }

    private Long currentActorId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return principal.getUser().getId();
        }
        return null;
    }
}
