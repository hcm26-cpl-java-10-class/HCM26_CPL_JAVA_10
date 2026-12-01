package com.example.starter_project_2025.system.training;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.training.entity.ClassActivityEntity;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
public class ClassHistoryService {
    private final ClassActivityEntityRepository activities;
    private final TrainingClassRepository classes;
    private final ObjectMapper objectMapper;
    private final Clock trainingClassClock;

    public enum Action { CREATED, UPDATED, DEACTIVATED, RESTORED, APPROVAL_REQUESTED, APPROVAL_APPROVED, APPROVAL_REJECTED }
    public record Entry(Long id, Action action, Long actorId, String actor, Instant occurredAt,
                        Map<String, Object> before, Map<String, Object> after) {}

    public static Long currentActorId() {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication != null && authentication.isAuthenticated() && authentication.getPrincipal() instanceof UserPrincipal principal
                ? principal.getUser().getId() : null;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(Action action, TrainingClassDTO before, TrainingClassDTO after) {
        record(action, after.getId(), snapshot(before), snapshot(after));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(Action action, Long classId, Map<String, Object> before, Map<String, Object> after) {
        if (action == Action.UPDATED && before.equals(after)) return;
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        boolean authenticated = authentication != null && authentication.isAuthenticated() && !"anonymousUser".equals(authentication.getPrincipal());
        String actor = authenticated ? redact(authentication.getName()) : "Hệ thống";
        Long actorId = currentActorId();
        var now = trainingClassClock.instant();
        activities.save(ClassActivityEntity.builder().trainingClass(classes.getReferenceById(classId)).type("history").initials("LS")
                .author(actor.substring(0, Math.min(actor.length(), 100))).content(action.name())
                .timestamp(now.toString()).auditAction(action.name()).auditAt(now).actorId(actorId)
                .beforeState(toJson(before)).afterState(toJson(after)).build());
    }

    @Transactional(readOnly = true)
    public Page<Entry> list(Long classId, int page, int size, String search, Action action) {
        if (!classes.existsById(classId)) throw new ResourceNotFoundException("Không tìm thấy lớp học.");
        if (page < 0 || size < 1 || size > 100 || search.length() > 100) throw new BadRequestException("Bộ lọc lịch sử không hợp lệ.");
        String term = "%" + search.trim().toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        return activities.findAll((root, query, builder) -> {
            var filters = new ArrayList<jakarta.persistence.criteria.Predicate>();
            filters.add(builder.equal(root.get("trainingClass").get("id"), classId));
            filters.add(builder.isNotNull(root.get("auditAction")));
            if (action != null) filters.add(builder.equal(root.get("auditAction"), action.name()));
            if (!search.isBlank()) filters.add(builder.or(builder.like(builder.lower(root.get("author")), term, '!'),
                    builder.like(builder.lower(root.get("auditAction")), term, '!'),
                    builder.like(builder.lower(root.get("beforeState").as(String.class)), term, '!'),
                    builder.like(builder.lower(root.get("afterState").as(String.class)), term, '!')));
            return builder.and(filters.toArray(jakarta.persistence.criteria.Predicate[]::new));
        }, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "auditAt", "id")))
                .map(row -> new Entry(row.getId(), Action.valueOf(row.getAuditAction()), row.getActorId(), row.getAuthor(),
                        row.getAuditAt(), fromJson(row.getBeforeState()), fromJson(row.getAfterState())));
    }

    private Map<String, Object> snapshot(TrainingClassDTO profile) {
        if (profile == null) return Map.of();
        Map<String, Object> state = new LinkedHashMap<>();
        state.put("code", profile.getCode()); state.put("name", profile.getName()); state.put("status", profile.getStatus());
        state.put("site", profile.getSite()); state.put("traineeType", profile.getTraineeType()); state.put("program", profile.getProgram());
        state.put("startDate", profile.getStartDate()); state.put("endDate", profile.getEndDate()); state.put("plannedSize", profile.getPlannedSize());
        state.put("classAdmin", profile.getClassAdmin()); state.put("masterTrainer", profile.getMasterTrainer()); state.put("masterTrainerId", profile.getMasterTrainerId());
        state.put("classAdminId", profile.getClassAdminId());
        state.put("deliveryType", profile.getDeliveryType()); state.put("formatType", profile.getFormatType()); state.put("location", profile.getLocation());
        state.put("skills", profile.getSkills());
        state.put("isActive", profile.getIsActive());
        return state;
    }

    public static String redact(String value) {
        if (value == null) return null;
        return value.replaceAll("eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+", "[đã ẩn]")
                .replaceAll("(?i)(password|token|authorization|mật khẩu)\\s*[:=]\\s*[^\\s,;]+", "$1=[đã ẩn]")
                .replaceAll("(?i)(https?://[^\\s?#]+)[?#][^\\s]*", "$1");
    }

    private String toJson(Map<String, Object> state) {
        try {
            Map<String, Object> safe = new LinkedHashMap<>();
            state.forEach((key, value) -> safe.put(key, value instanceof String text ? redact(text) : value));
            return objectMapper.writeValueAsString(safe);
        } catch (JsonProcessingException error) { throw new IllegalStateException("Không thể ghi lịch sử lớp học.", error); }
    }

    private Map<String, Object> fromJson(String json) {
        if (json == null) return Map.of();
        try { return objectMapper.readValue(json, new TypeReference<>() {}); }
        catch (JsonProcessingException error) { throw new IllegalStateException("Không thể đọc lịch sử lớp học.", error); }
    }
}
