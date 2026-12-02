package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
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
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LiveInterviewMessageServiceTest {

    @Mock
    private InterviewSessionRepository sessionRepository;
    @Mock
    private InterviewParticipantRepository participantRepository;
    @Mock
    private InterviewRoomMessageRepository messageRepository;

    private LiveInterviewMessageService service;

    @BeforeEach
    void setUp() {
        service = new LiveInterviewMessageService(
                sessionRepository,
                participantRepository,
                messageRepository,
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
    void hostAndParticipantExchangeMessagesWhileOutsidersAndEndedSessionsAreBlocked() {
        UserPrincipal teacher = userPrincipal(10L, "TEACHER");
        UserPrincipal student = userPrincipal(20L, "STUDENT");
        UserPrincipal outsider = userPrincipal(99L, "STUDENT");

        InterviewSession session = new InterviewSession();
        session.setId(1L);
        session.setOwner(teacher.getUser());
        session.setStatus(InterviewSessionStatus.IN_PROGRESS);
        session.setIsActive(true);

        InterviewParticipant participant = new InterviewParticipant();
        participant.setId(50L);
        participant.setSession(session);
        participant.setStudent(student.getUser());
        participant.setStatus(InterviewParticipantStatus.IN_INTERVIEW);
        participant.setIsActive(true);

        when(sessionRepository.findByIdAndIsActiveTrue(1L)).thenReturn(Optional.of(session));
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(1L, 20L))
                .thenReturn(Optional.of(participant));
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(1L, 99L))
                .thenReturn(Optional.empty());
        when(messageRepository.save(any())).thenAnswer(inv -> {
            InterviewRoomMessage m = inv.getArgument(0);
            m.setId(100L);
            return m;
        });

        assertThrows(AccessDeniedException.class, () -> service.listMessages(1L, outsider));

        var hostMsg = service.sendMessage(1L, "Welcome to the call!", teacher);
        assertEquals("HOST", hostMsg.senderRole());
        assertTrue(hostMsg.fromMe());
        assertEquals("Welcome to the call!", hostMsg.messageText());

        var studentMsg = service.sendMessage(1L, "Thanks, I can hear you clearly.", student);
        assertEquals("PARTICIPANT", studentMsg.senderRole());
        assertTrue(studentMsg.fromMe());

        InterviewRoomMessage stored = new InterviewRoomMessage();
        stored.setId(100L);
        stored.setSession(session);
        stored.setSender(teacher.getUser());
        stored.setSenderRole("HOST");
        stored.setMessageText("Welcome to the call!");
        when(messageRepository.findAllBySession_IdAndIsActiveTrueOrderBySentAtAscIdAsc(1L))
                .thenReturn(List.of(stored));

        var listForStudent = service.listMessages(1L, student);
        assertEquals(1, listForStudent.size());
        assertFalse(listForStudent.get(0).fromMe());

        session.setStatus(InterviewSessionStatus.COMPLETED);
        assertThrows(BadRequestException.class, () -> service.sendMessage(1L, "Late note", student));
    }
}
