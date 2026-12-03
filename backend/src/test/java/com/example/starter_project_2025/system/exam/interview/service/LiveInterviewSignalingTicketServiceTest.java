package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.signaling.LiveInterviewSignalingTicketService;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LiveInterviewSignalingTicketServiceTest {

    @Mock
    private InterviewSessionRepository sessionRepository;
    @Mock
    private InterviewParticipantRepository participantRepository;

    private LiveInterviewSignalingTicketService service;

    @BeforeEach
    void setUp() {
        service = new LiveInterviewSignalingTicketService(
                sessionRepository,
                participantRepository,
                new ExamAccessGuard()
        );
    }

    private UserPrincipal userPrincipal(Long id, String roleName) {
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

    @Test
    void enforcesStrictTeacherOwnershipAndParticipantCallStatusBeforeIssuingTicket() {
        UserPrincipal owner = userPrincipal(10L, "TEACHER");
        UserPrincipal otherTeacher = userPrincipal(11L, "TEACHER");
        UserPrincipal student = userPrincipal(20L, "STUDENT");
        UserPrincipal otherStudent = userPrincipal(21L, "STUDENT");

        InterviewSession session = new InterviewSession();
        session.setId(5L);
        session.setOwner(owner.getUser());
        session.setStatus(InterviewSessionStatus.IN_PROGRESS);
        session.setIsActive(true);

        InterviewParticipant participant = new InterviewParticipant();
        participant.setId(50L);
        participant.setSession(session);
        participant.setStudent(student.getUser());
        participant.setStatus(InterviewParticipantStatus.WAITING);
        participant.setIsActive(true);

        when(sessionRepository.findByIdAndIsActiveTrue(5L)).thenReturn(Optional.of(session));
        when(participantRepository.findByIdAndSession_IdAndIsActiveTrue(50L, 5L))
                .thenReturn(Optional.of(participant));

        // Cannot issue ticket while participant is still WAITING.
        assertThrows(AccessDeniedException.class, () -> service.issue(student, 5L, 50L, "STUDENT"));
        assertThrows(AccessDeniedException.class, () -> service.issue(owner, 5L, 50L, "TEACHER"));

        // Move participant to CALLED.
        participant.setStatus(InterviewParticipantStatus.CALLED);

        // Non-owner teacher and wrong student are denied.
        assertThrows(AccessDeniedException.class, () -> service.issue(otherTeacher, 5L, 50L, "TEACHER"));
        assertThrows(AccessDeniedException.class, () -> service.issue(otherStudent, 5L, 50L, "STUDENT"));
        // Student pretending to be TEACHER is denied.
        assertThrows(AccessDeniedException.class, () -> service.issue(student, 5L, 50L, "TEACHER"));

        String teacherTicket = service.issue(owner, 5L, 50L, "TEACHER");
        String studentTicket = service.issue(student, 5L, 50L, "STUDENT");

        assertNotNull(teacherTicket);
        assertNotNull(studentTicket);

        // Ticket is single-use.
        var consumed = service.consume(teacherTicket);
        assertTrue(consumed.isPresent());
        assertEquals(5L, consumed.get().sessionId());
        assertEquals(50L, consumed.get().participantId());
        assertEquals("TEACHER", consumed.get().role());
        assertTrue(service.consume(teacherTicket).isEmpty());
    }
}
