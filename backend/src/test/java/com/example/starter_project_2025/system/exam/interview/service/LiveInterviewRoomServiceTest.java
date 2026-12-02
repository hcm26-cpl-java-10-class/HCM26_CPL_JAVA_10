package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.signaling.LiveInterviewGroupSignalingHandler;
import com.example.starter_project_2025.system.exam.interview.signaling.LiveInterviewSignalingHandler;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class LiveInterviewRoomServiceTest {

    @Mock
    private InterviewSessionRepository sessionRepository;
    @Mock
    private InterviewParticipantRepository participantRepository;
    @Mock
    private LiveInterviewSignalingHandler signalingHandler;
    @Mock
    private LiveInterviewGroupSignalingHandler groupSignalingHandler;

    private LiveInterviewRoomService service;

    @BeforeEach
    void setUp() {
        service = new LiveInterviewRoomService(
                sessionRepository,
                participantRepository,
                new ExamAccessGuard(),
                signalingHandler,
                groupSignalingHandler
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

    private InterviewSession activeSession(Long id, User owner, InterviewSessionStatus status) {
        InterviewSession s = new InterviewSession();
        s.setId(id);
        s.setTitle("Backend 1-1 Interview");
        s.setOwner(owner);
        s.setRoomCode("ABCD2345");
        s.setStatus(status);
        s.setIsActive(true);
        return s;
    }

    private InterviewParticipant participant(
            Long id,
            InterviewSession session,
            User student,
            InterviewParticipantStatus status,
            int order
    ) {
        InterviewParticipant p = new InterviewParticipant();
        p.setId(id);
        p.setSession(session);
        p.setStudent(student);
        p.setStatus(status);
        p.setQueueOrder(order);
        p.setIsActive(true);
        return p;
    }

    @Test
    void callParticipantEnforcesOwnerAuthorizationAndStrictOneToOneRule() {
        UserPrincipal owner = userPrincipal(10L, "TEACHER");
        UserPrincipal otherTeacher = userPrincipal(11L, "TEACHER");
        UserPrincipal s1 = userPrincipal(20L, "STUDENT");
        UserPrincipal s2 = userPrincipal(21L, "STUDENT");

        InterviewSession session = activeSession(1L, owner.getUser(), InterviewSessionStatus.WAITING);
        InterviewParticipant p1 = participant(101L, session, s1.getUser(), InterviewParticipantStatus.WAITING, 1);
        InterviewParticipant p2 = participant(102L, session, s2.getUser(), InterviewParticipantStatus.WAITING, 2);

        when(sessionRepository.findByIdAndIsActiveTrue(1L)).thenReturn(Optional.of(session));

        // Another teacher who does not own the session is denied.
        assertThrows(AccessDeniedException.class, () -> service.callParticipant(1L, 101L, otherTeacher));

        when(participantRepository.findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(1L))
                .thenReturn(List.of(p1, p2));
        when(participantRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(sessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var called = service.callParticipant(1L, 101L, owner);
        assertEquals(InterviewParticipantStatus.IN_INTERVIEW, called.status());
        assertEquals(InterviewSessionStatus.IN_PROGRESS, session.getStatus());

        // Calling a second student while p1 is active is rejected (strict 1-1).
        assertThrows(BadRequestException.class, () -> service.callParticipant(1L, 102L, owner));
    }

    @Test
    void enterCallRequiresCalledStatusAndLeaveCallFreesSlot() {
        UserPrincipal owner = userPrincipal(10L, "TEACHER");
        UserPrincipal s1 = userPrincipal(20L, "STUDENT");
        InterviewSession session = activeSession(1L, owner.getUser(), InterviewSessionStatus.IN_PROGRESS);
        InterviewParticipant p1 = participant(101L, session, s1.getUser(), InterviewParticipantStatus.WAITING, 1);

        when(sessionRepository.findByIdAndIsActiveTrue(1L)).thenReturn(Optional.of(session));
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(1L, 20L))
                .thenReturn(Optional.of(p1));

        // Student cannot enter live call before teacher calls them.
        assertThrows(BadRequestException.class, () -> service.enterCall(1L, s1));

        p1.setStatus(InterviewParticipantStatus.CALLED);
        when(participantRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var inInterview = service.enterCall(1L, s1);
        assertEquals(InterviewParticipantStatus.IN_INTERVIEW, inInterview.status());
        assertNotNull(inInterview.startedAt());

        var leftCall = service.leaveCall(1L, s1);
        assertEquals(InterviewParticipantStatus.WAITING, leftCall.status());
        verify(signalingHandler).notifyCallEnded(1L, 101L, "STUDENT_LEFT_CALL");
    }

    @Test
    void completeParticipantAndEndSessionNotifySignalingAndHideOtherStudentsFromStudentRoomState() {
        UserPrincipal owner = userPrincipal(10L, "TEACHER");
        UserPrincipal s1 = userPrincipal(20L, "STUDENT");
        UserPrincipal s2 = userPrincipal(21L, "STUDENT");
        UserPrincipal outsider = userPrincipal(99L, "STUDENT");

        InterviewSession session = activeSession(1L, owner.getUser(), InterviewSessionStatus.IN_PROGRESS);
        InterviewParticipant p1 = participant(101L, session, s1.getUser(), InterviewParticipantStatus.IN_INTERVIEW, 1);
        InterviewParticipant p2 = participant(102L, session, s2.getUser(), InterviewParticipantStatus.WAITING, 2);

        when(sessionRepository.findByIdAndIsActiveTrue(1L)).thenReturn(Optional.of(session));
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(1L, 99L))
                .thenReturn(Optional.empty());
        assertThrows(AccessDeniedException.class, () -> service.getRoomState(1L, outsider));

        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(1L, 20L))
                .thenReturn(Optional.of(p1));
        var studentRoom = service.getRoomState(1L, s1);
        assertFalse(studentRoom.isOwner());
        assertNotNull(studentRoom.myParticipant());
        assertNull(studentRoom.activeParticipant());
        assertTrue(studentRoom.participants().isEmpty());

        when(participantRepository.findByIdAndSession_IdAndIsActiveTrue(101L, 1L))
                .thenReturn(Optional.of(p1));
        when(participantRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var completed = service.completeParticipant(1L, 101L, owner);
        assertEquals(InterviewParticipantStatus.COMPLETED, completed.status());
        verify(signalingHandler).notifyCallEnded(1L, 101L, "COMPLETED");

        p2.setStatus(InterviewParticipantStatus.CALLED);
        when(participantRepository.findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(1L))
                .thenReturn(List.of(p1, p2));
        when(sessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var ended = service.endSession(1L, owner);
        assertEquals(InterviewSessionStatus.COMPLETED, ended.sessionStatus());
        assertEquals(InterviewParticipantStatus.COMPLETED, p2.getStatus());
        verify(signalingHandler).notifyCallEnded(1L, 102L, "SESSION_ENDED");
        verify(groupSignalingHandler).notifySessionEnded(1L, "SESSION_ENDED");
    }

    @Test
    void groupModeAllowsCallingMultipleWaitingStudentsAndCallAll() {
        UserPrincipal owner = userPrincipal(10L, "TEACHER");
        UserPrincipal s1 = userPrincipal(20L, "STUDENT");
        UserPrincipal s2 = userPrincipal(21L, "STUDENT");

        InterviewSession session = activeSession(9L, owner.getUser(), InterviewSessionStatus.WAITING);
        session.setRoomMode(InterviewRoomMode.GROUP);

        InterviewParticipant p1 = participant(201L, session, s1.getUser(), InterviewParticipantStatus.WAITING, 1);
        InterviewParticipant p2 = participant(202L, session, s2.getUser(), InterviewParticipantStatus.WAITING, 2);

        when(sessionRepository.findByIdAndIsActiveTrue(9L)).thenReturn(Optional.of(session));
        when(participantRepository.findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(9L))
                .thenReturn(List.of(p1, p2));
        when(participantRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(sessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var admitted = service.callAllWaitingParticipants(9L, owner);
        assertEquals(2, admitted.size());
        assertEquals(InterviewParticipantStatus.IN_INTERVIEW, p1.getStatus());
        assertEquals(InterviewParticipantStatus.IN_INTERVIEW, p2.getStatus());
        assertEquals(InterviewSessionStatus.IN_PROGRESS, session.getStatus());
    }
}
