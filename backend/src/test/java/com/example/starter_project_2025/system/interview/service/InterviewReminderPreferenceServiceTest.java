package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.InterviewReminderPreference;
import com.example.starter_project_2025.system.interview.dto.InterviewReminderPreferenceRequest;
import com.example.starter_project_2025.system.interview.repository.InterviewReminderPreferenceRepository;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashSet;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InterviewReminderPreferenceServiceTest {

    @Mock
    private InterviewReminderPreferenceRepository preferenceRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TenantRepository tenantRepository;

    @InjectMocks
    private InterviewReminderPreferenceService service;

    private User student;
    private UserPrincipal principal;

    @BeforeEach
    void setUp() {
        Role role = new Role();
        role.setId(100L);
        role.setName("STUDENT");
        role.setIsActive(true);
        student = new User();
        student.setId(1L);
        student.setTenantId(10L);
        student.setIsActive(true);
        student.setLocked(false);
        student.setRoles(new HashSet<>(Set.of(role)));
        principal = new UserPrincipal(student, Set.<GrantedAuthority>of());

        Tenant tenant = new Tenant();
        tenant.setId(10L);
        tenant.setActive(true);
        tenant.setIsActive(true);
        when(userRepository.findByIdAndIsActiveTrue(student.getId())).thenReturn(Optional.of(student));
        when(tenantRepository.findById(10L)).thenReturn(Optional.of(tenant));
    }

    @Test
    void missingPreferenceDefaultsToTwentyFourHours() {
        when(preferenceRepository.findByUser_Id(student.getId())).thenReturn(Optional.empty());

        assertEquals(24, service.get(principal).reminderHours());
    }

    @Test
    void unsupportedReminderLeadTimeIsRejected() {
        assertEquals(422, assertThrows(
                ResponseStatusException.class,
                () -> service.update(new InterviewReminderPreferenceRequest(6), principal))
                .getStatusCode()
                .value());
        verify(preferenceRepository, never()).saveAndFlush(any());
    }

    @Test
    void validPreferenceIsPersistedForAuthenticatedUser() {
        when(preferenceRepository.findByUser_Id(student.getId())).thenReturn(Optional.empty());
        when(preferenceRepository.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.update(new InterviewReminderPreferenceRequest(1), principal);

        assertEquals(1, result.reminderHours());
        verify(preferenceRepository).saveAndFlush(any(InterviewReminderPreference.class));
    }
}
