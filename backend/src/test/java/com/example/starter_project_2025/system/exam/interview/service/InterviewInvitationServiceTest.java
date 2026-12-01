package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.course.Course;
import com.example.starter_project_2025.system.demo.course.CourseRepository;
import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.demo.department.DepartmentRepository;
import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollmentService;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewBatchInviteItemDTO;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewInviteEmailsRequest;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewInviteGroupRequest;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InterviewInvitationServiceTest {

    @Mock
    private InterviewSessionRepository sessionRepository;
    @Mock
    private InterviewInvitationRepository invitationRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private CourseRepository courseRepository;
    @Mock
    private CourseEnrollmentService courseEnrollmentService;
    @Mock
    private DepartmentRepository departmentRepository;

    private InterviewInvitationService service;

    @BeforeEach
    void setUp() {
        service = new InterviewInvitationService(
                sessionRepository,
                invitationRepository,
                userRepository,
                courseRepository,
                courseEnrollmentService,
                departmentRepository,
                new ExamAccessGuard()
        );
    }

    private UserPrincipal principal(Long id, String roleName) {
        Role role = Role.builder().name(roleName).isActive(true).build();
        User user = User.builder()
                .id(id)
                .email("user" + id + "@example.com")
                .firstName("User")
                .lastName(String.valueOf(id))
                .passwordHash("hash")
                .isActive(true)
                .isGuest(false)
                .locked(false)
                .roles(Set.of(role))
                .build();
        return UserPrincipal.fromUser(user);
    }

    private InterviewSession session(Long id, User owner) {
        InterviewSession s = new InterviewSession();
        s.setId(id);
        s.setTitle("Live Java Interview");
        s.setOwner(owner);
        s.setRoomCode("CODE1234");
        s.setStatus(InterviewSessionStatus.WAITING);
        s.setIsActive(true);
        return s;
    }

    @Test
    void inviteByEmailsReturnsEmailNotRegisteredForUnknownAndSkipsDuplicates() {
        UserPrincipal teacher = principal(1L, "TEACHER");
        UserPrincipal student = principal(2L, "STUDENT");
        InterviewSession s = session(10L, teacher.getUser());

        when(sessionRepository.findByIdAndIsActiveTrue(10L)).thenReturn(Optional.of(s));
        when(userRepository.findByEmail("user2@example.com")).thenReturn(Optional.of(student.getUser()));
        when(userRepository.findByEmail("missing@example.com")).thenReturn(Optional.empty());
        when(invitationRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(10L, 2L))
                .thenReturn(Optional.empty());
        when(invitationRepository.save(any())).thenAnswer(inv -> {
            InterviewInvitation entity = inv.getArgument(0);
            entity.setId(100L);
            return entity;
        });

        var res = service.inviteByEmails(
                10L,
                new InterviewInviteEmailsRequest(
                        List.of("user2@example.com", "user2@example.com", "missing@example.com", "bad-email"),
                        "Bring portfolio",
                        null
                ),
                teacher
        );

        assertEquals(1, res.invitedCount());
        assertEquals(1, res.skippedCount());
        assertEquals(1, res.notRegisteredCount());
        assertEquals(1, res.failedCount());
        assertEquals(InterviewBatchInviteItemDTO.Outcome.EMAIL_NOT_REGISTERED, res.items().get(2).status());
        verify(userRepository, never()).save(any());
    }

    @Test
    void inviteByCourseAndDepartmentValidateMembershipStrictly() {
        UserPrincipal teacher = principal(1L, "TEACHER");
        User member = principal(2L, "STUDENT").getUser();
        InterviewSession s = session(10L, teacher.getUser());

        when(sessionRepository.findByIdAndIsActiveTrue(10L)).thenReturn(Optional.of(s));
        when(courseRepository.findById(5L)).thenReturn(Optional.of(new Course()));
        when(courseEnrollmentService.getActiveStudentsByCourse(5L)).thenReturn(List.of(member));
        when(invitationRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(10L, 2L)).thenReturn(Optional.empty());
        when(invitationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var courseRes = service.inviteByCourse(
                10L,
                new InterviewInviteGroupRequest(5L, List.of(2L, 999L), null, null),
                teacher
        );
        assertEquals(1, courseRes.invitedCount());
        assertEquals(1, courseRes.failedCount());

        when(departmentRepository.findById(8L)).thenReturn(Optional.of(new Department()));
        when(userRepository.findActiveStudentsByDepartmentId(8L)).thenReturn(List.of(member));

        var deptRes = service.inviteByDepartment(
                10L,
                new InterviewInviteGroupRequest(8L, List.of(999L), null, null),
                teacher
        );
        assertEquals(0, deptRes.invitedCount());
        assertEquals(1, deptRes.failedCount());
    }

    @Test
    void resendRejectsRevokedAndAcceptEnforcesOwnershipAndExpiry() {
        UserPrincipal teacher = principal(1L, "TEACHER");
        UserPrincipal student = principal(2L, "STUDENT");
        UserPrincipal otherStudent = principal(3L, "STUDENT");
        InterviewSession s = session(10L, teacher.getUser());

        InterviewInvitation revoked = new InterviewInvitation();
        revoked.setId(50L);
        revoked.setSession(s);
        revoked.setStudent(student.getUser());
        revoked.setStatus(InterviewInvitationStatus.REVOKED);
        revoked.setIsActive(true);

        when(sessionRepository.findByIdAndIsActiveTrue(10L)).thenReturn(Optional.of(s));
        when(invitationRepository.findById(50L)).thenReturn(Optional.of(revoked));

        assertThrows(BadRequestException.class, () -> service.resendInvitation(50L, teacher));

        InterviewInvitation pending = new InterviewInvitation();
        pending.setId(51L);
        pending.setSession(s);
        pending.setStudent(student.getUser());
        pending.setStatus(InterviewInvitationStatus.PENDING);
        pending.setExpiresAt(LocalDateTime.now().minusMinutes(5));
        pending.setIsActive(true);

        when(invitationRepository.findById(51L)).thenReturn(Optional.of(pending));
        assertThrows(AccessDeniedException.class, () -> service.acceptInvitation(51L, otherStudent));
        assertThrows(BadRequestException.class, () -> service.acceptInvitation(51L, student));
        assertEquals(InterviewInvitationStatus.EXPIRED, pending.getStatus());
    }

    @Test
    void listMyInvitationsProtectsRoomCodeUntilAccepted() {
        UserPrincipal teacher = principal(1L, "TEACHER");
        UserPrincipal student = principal(2L, "STUDENT");
        InterviewSession s = session(10L, teacher.getUser());

        InterviewInvitation pending = new InterviewInvitation();
        pending.setId(60L);
        pending.setSession(s);
        pending.setStudent(student.getUser());
        pending.setStatus(InterviewInvitationStatus.PENDING);

        InterviewInvitation accepted = new InterviewInvitation();
        accepted.setId(61L);
        accepted.setSession(s);
        accepted.setStudent(student.getUser());
        accepted.setStatus(InterviewInvitationStatus.ACCEPTED);

        when(invitationRepository.findAllByStudent_IdAndIsActiveTrueOrderByCreatedAtDesc(2L))
                .thenReturn(List.of(pending, accepted));

        var list = service.listMyInvitations(student);
        assertEquals(2, list.size());
        assertNull(list.get(0).roomCode());
        assertEquals("CODE1234", list.get(1).roomCode());
    }
}
