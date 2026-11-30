package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.InterviewReminderPreference;
import com.example.starter_project_2025.system.interview.dto.InterviewReminderPreferenceDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewReminderPreferenceRequest;
import com.example.starter_project_2025.system.interview.repository.InterviewReminderPreferenceRepository;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Set;

import static org.springframework.http.HttpStatus.UNPROCESSABLE_ENTITY;

@Service
@RequiredArgsConstructor
public class InterviewReminderPreferenceService {

    private static final Set<String> ALLOWED_ROLES = Set.of("STUDENT", "TEACHER", "MENTOR", "ADMIN");
    private static final Set<Integer> ALLOWED_REMINDER_HOURS = Set.of(0, 1, 24, 48);

    private final InterviewReminderPreferenceRepository preferenceRepository;
    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;

    @Transactional(readOnly = true)
    public InterviewReminderPreferenceDTO get(UserPrincipal principal) {
        User user = requireActor(principal);
        return new InterviewReminderPreferenceDTO(
                preferenceRepository.findByUser_Id(user.getId())
                        .map(InterviewReminderPreference::getReminderHours)
                        .orElse(24));
    }

    @Transactional
    public InterviewReminderPreferenceDTO update(
            InterviewReminderPreferenceRequest request,
            UserPrincipal principal) {
        User user = requireActor(principal);
        if (!ALLOWED_REMINDER_HOURS.contains(request.reminderHours())) {
            throw new ResponseStatusException(
                    UNPROCESSABLE_ENTITY,
                    "Choose a reminder of 1, 24, or 48 hours before the interview, or disable reminders.");
        }
        InterviewReminderPreference preference = preferenceRepository.findByUser_Id(user.getId())
                .orElseGet(() -> {
                    InterviewReminderPreference created = new InterviewReminderPreference();
                    created.setUser(user);
                    return created;
                });
        preference.setReminderHours(request.reminderHours());
        InterviewReminderPreference saved = preferenceRepository.saveAndFlush(preference);
        return new InterviewReminderPreferenceDTO(saved.getReminderHours());
    }

    private User requireActor(UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || principal.getUser().getId() == null) {
            throw new AccessDeniedException("Authenticated user is required.");
        }
        Long tenantId = principal.getUser().getTenantId();
        if (tenantId == null) {
            throw new AccessDeniedException("A tenant scope is required.");
        }
        User user = userRepository.findByIdAndIsActiveTrue(principal.getUser().getId())
                .orElseThrow(() -> new AccessDeniedException("User is unavailable."));
        if (!tenantId.equals(user.getTenantId())) {
            throw new AccessDeniedException("User is outside the active tenant.");
        }
        if (Boolean.TRUE.equals(user.getLocked())) {
            throw new AccessDeniedException("User account is locked.");
        }
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new AccessDeniedException("Tenant scope is unavailable."));
        if (!Boolean.TRUE.equals(tenant.getActive()) || !Boolean.TRUE.equals(tenant.getIsActive())) {
            throw new AccessDeniedException("The tenant is not active.");
        }
        boolean eligible = user.getRoles().stream()
                .filter(role -> Boolean.TRUE.equals(role.getIsActive()))
                .map(Role::getName)
                .anyMatch(roleName -> ALLOWED_ROLES.stream()
                        .anyMatch(allowedRole -> allowedRole.equalsIgnoreCase(roleName)));
        if (!eligible) {
            throw new AccessDeniedException("This feature is not available for your role.");
        }
        return user;
    }
}
