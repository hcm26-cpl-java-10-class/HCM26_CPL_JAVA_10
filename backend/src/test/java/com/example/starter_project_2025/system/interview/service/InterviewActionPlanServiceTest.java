package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.InterviewScorecard;
import com.example.starter_project_2025.system.interview.domain.MockInterview;
import com.example.starter_project_2025.system.interview.repository.InterviewActionItemRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewScorecardRepository;
import com.example.starter_project_2025.system.interview.repository.MockInterviewRepository;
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

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class InterviewActionPlanServiceTest {

    private static final Long TENANT_ID = 10L;
    private static final Long INTERVIEW_ID = 40L;

    @Mock
    private InterviewActionItemRepository actionItemRepository;
    @Mock
    private InterviewScorecardRepository scorecardRepository;
    @Mock
    private MockInterviewRepository interviewRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TenantRepository tenantRepository;
    @Mock
    private InterviewAuditWriter auditWriter;
    @Mock
    private InterviewOutboxService outboxService;

    @InjectMocks
    private InterviewActionPlanService service;

    private User student;
    private User otherStudent;
    private MockInterview interview;
    private InterviewScorecard scorecard;

    @BeforeEach
    void setUp() {
        student = user(101L, "STUDENT");
        otherStudent = user(102L, "STUDENT");
        User interviewer = user(103L, "TEACHER");
        interview = new MockInterview();
        interview.setId(INTERVIEW_ID);
        interview.setTenantId(TENANT_ID);
        interview.setStudent(student);
        interview.setInterviewer(interviewer);
        scorecard = new InterviewScorecard();
        scorecard.setInterview(interview);
        interview.setScorecard(scorecard);

        Tenant tenant = new Tenant();
        tenant.setId(TENANT_ID);
        tenant.setActive(true);
        tenant.setIsActive(true);
        when(userRepository.findByIdAndIsActiveTrue(student.getId())).thenReturn(Optional.of(student));
        when(tenantRepository.findById(TENANT_ID)).thenReturn(Optional.of(tenant));
        when(interviewRepository.findByIdAndTenantId(INTERVIEW_ID, TENANT_ID))
                .thenReturn(Optional.of(interview));
    }

    @Test
    void unpublishedActionPlanIsNotReturnedToStudent() {
        when(scorecardRepository.findByInterview_Id(INTERVIEW_ID)).thenReturn(Optional.of(scorecard));

        var result = service.getItems(INTERVIEW_ID, principal(student));

        assertEquals(List.of(), result);
        verify(actionItemRepository, never()).findAllByScorecard_IdOrderByCreatedAtAsc(scorecard.getId());
    }

    @Test
    void studentCannotReadAnotherLearnersPracticeActions() {
        interview.setStudent(otherStudent);

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getItems(INTERVIEW_ID, principal(student)));
    }

    private static User user(Long id, String roleName) {
        Role role = new Role();
        role.setId(id + 1000);
        role.setName(roleName);
        role.setIsActive(true);
        User user = new User();
        user.setId(id);
        user.setTenantId(TENANT_ID);
        user.setIsActive(true);
        user.setLocked(false);
        user.setRoles(new HashSet<>(Set.of(role)));
        return user;
    }

    private static UserPrincipal principal(User user) {
        return new UserPrincipal(user, Set.<GrantedAuthority>of());
    }
}
