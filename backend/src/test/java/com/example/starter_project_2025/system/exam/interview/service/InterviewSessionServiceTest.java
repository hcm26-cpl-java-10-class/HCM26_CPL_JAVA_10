package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.dto.CreateInterviewSessionRequest;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewSessionQuestionInput;
import com.example.starter_project_2025.system.question.core.domain.Difficulty;
import com.example.starter_project_2025.system.question.core.domain.Question;
import com.example.starter_project_2025.system.question.core.domain.QuestionOption;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class InterviewSessionServiceTest {

    @Mock
    private InterviewSessionRepository sessionRepository;
    @Mock
    private InterviewSessionQuestionRepository questionRepository;
    @Mock
    private InterviewInvitationRepository invitationRepository;
    @Mock
    private InterviewParticipantRepository participantRepository;
    @Mock
    private QuestionRepository bankQuestionRepository;

    private InterviewSessionService service;

    @BeforeEach
    void setUp() {
        service = new InterviewSessionService(
                sessionRepository,
                questionRepository,
                invitationRepository,
                participantRepository,
                bankQuestionRepository,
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

    private InterviewSession activeSession(Long id, User owner, String code, InterviewSessionStatus status) {
        InterviewSession s = new InterviewSession();
        s.setId(id);
        s.setTitle("Java Spring Interview");
        s.setOwner(owner);
        s.setRoomCode(code);
        s.setStatus(status);
        s.setIsActive(true);
        return s;
    }

    @Test
    void createSessionConvertsMcqBankQuestionToOralSnapshotAndGeneratesRoomCode() {
        UserPrincipal teacher = userPrincipal(10L, "TEACHER");

        Question mcq = new Question();
        mcq.setId(99L);
        mcq.setContent("Explain Spring Bean lifecycle");
        mcq.setType(QuestionType.MULTIPLE_CHOICE);
        mcq.setDifficulty(Difficulty.MEDIUM);
        mcq.setPoints(5);
        mcq.setIsActive(true);
        mcq.setOptions(List.of(new QuestionOption()));

        when(sessionRepository.existsByRoomCodeIgnoreCase(anyString())).thenReturn(false);
        when(sessionRepository.save(any())).thenAnswer(inv -> {
            InterviewSession saved = inv.getArgument(0);
            saved.setId(1L);
            return saved;
        });
        when(bankQuestionRepository.findById(99L)).thenReturn(Optional.of(mcq));
        when(questionRepository.save(any())).thenAnswer(inv -> {
            InterviewSessionQuestion q = inv.getArgument(0);
            q.setId(500L);
            return q;
        });

        var req = new CreateInterviewSessionRequest(
                "Backend Interview",
                "Round 1",
                null,
                null,
                30,
                false,
                null,
                List.of(new InterviewSessionQuestionInput(99L, null, null, null, null, null, null))
        );

        var dto = service.createSession(req, teacher);

        assertEquals(1L, dto.id());
        assertNotNull(dto.roomCode());
        assertEquals(8, dto.roomCode().length());
        assertEquals("/interviews/join?code=" + dto.roomCode(), dto.joinPath());
        assertEquals(InterviewSessionStatus.WAITING, dto.status());
        assertEquals(1, dto.questions().size());
        assertEquals("ORAL", dto.questions().get(0).questionType());
        assertEquals("Explain Spring Bean lifecycle", dto.questions().get(0).questionText());
        assertEquals(BigDecimal.valueOf(5), dto.questions().get(0).maxScore());
        verify(participantRepository, never()).save(any());
    }

    @Test
    void createSessionRejectsDuplicateBankQuestionsAndStudents() {
        UserPrincipal student = userPrincipal(20L, "STUDENT");
        var req = new CreateInterviewSessionRequest("Test", null, null, null, null, false, null, List.of());
        assertThrows(AccessDeniedException.class, () -> service.createSession(req, student));

        UserPrincipal teacher = userPrincipal(10L, "TEACHER");
        Question q = new Question();
        q.setId(7L);
        q.setContent("What is OOP?");
        q.setType(QuestionType.ESSAY);
        q.setIsActive(true);
        when(sessionRepository.existsByRoomCodeIgnoreCase(anyString())).thenReturn(false);
        when(sessionRepository.save(any())).thenAnswer(inv -> {
            InterviewSession saved = inv.getArgument(0);
            saved.setId(2L);
            return saved;
        });
        when(bankQuestionRepository.findById(7L)).thenReturn(Optional.of(q));
        when(questionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var dupReq = new CreateInterviewSessionRequest(
                "Dup test",
                null,
                null,
                null,
                null,
                false,
                null,
                List.of(
                        new InterviewSessionQuestionInput(7L, null, null, null, null, null, null),
                        new InterviewSessionQuestionInput(7L, null, null, null, null, null, null)
                )
        );
        assertThrows(BadRequestException.class, () -> service.createSession(dupReq, teacher));
    }

    @Test
    void resolveByCodeDoesNotCreateParticipantAndAllowsValidCodeIntoWaitingRoom() {
        UserPrincipal teacher = userPrincipal(10L, "TEACHER");
        UserPrincipal student = userPrincipal(20L, "STUDENT");
        InterviewSession session = activeSession(5L, teacher.getUser(), "ABCD2345", InterviewSessionStatus.WAITING);

        when(sessionRepository.findByRoomCodeIgnoreCaseAndIsActiveTrue("ABCD2345"))
                .thenReturn(Optional.of(session));
        when(invitationRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(5L, 20L))
                .thenReturn(Optional.empty());
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(5L, 20L))
                .thenReturn(Optional.empty());

        var resolve = service.resolveByCode(" abcd2345 ", student);
        assertTrue(resolve.canJoin());
        assertNull(resolve.denyReason());
        assertEquals("ABCD2345", resolve.roomCode());
        verify(participantRepository, never()).save(any());

        when(participantRepository.findMaxQueueOrderBySessionId(5L)).thenReturn(0);
        when(participantRepository.save(any())).thenAnswer(i -> {
            InterviewParticipant p = i.getArgument(0);
            p.setId(55L);
            return p;
        });

        var joined = service.joinByCode("ABCD2345", student);
        assertEquals(55L, joined.participantId());
        assertEquals(InterviewParticipantStatus.WAITING, joined.participantStatus());
    }

    @Test
    void joinByCodeAutoAcceptsPendingInvitationBlocksRevokedAndIsIdempotent() {
        UserPrincipal teacher = userPrincipal(10L, "TEACHER");
        UserPrincipal student = userPrincipal(20L, "STUDENT");
        InterviewSession session = activeSession(5L, teacher.getUser(), "ABCD2345", InterviewSessionStatus.WAITING);

        InterviewInvitation inv = new InterviewInvitation();
        inv.setId(30L);
        inv.setSession(session);
        inv.setStudent(student.getUser());
        inv.setStatus(InterviewInvitationStatus.REVOKED);

        when(sessionRepository.findByRoomCodeIgnoreCaseAndIsActiveTrue("ABCD2345"))
                .thenReturn(Optional.of(session));
        when(invitationRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(5L, 20L))
                .thenReturn(Optional.of(inv));
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(5L, 20L))
                .thenReturn(Optional.empty());

        assertThrows(AccessDeniedException.class, () -> service.joinByCode("ABCD2345", student));

        inv.setStatus(InterviewInvitationStatus.PENDING);
        when(invitationRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(participantRepository.findMaxQueueOrderBySessionId(5L)).thenReturn(2);
        when(participantRepository.save(any())).thenAnswer(i -> {
            InterviewParticipant p = i.getArgument(0);
            p.setId(77L);
            return p;
        });

        var joined = service.joinByCode("ABCD2345", student);
        assertEquals(77L, joined.participantId());
        assertEquals(InterviewParticipantStatus.WAITING, joined.participantStatus());
        assertEquals(3, joined.queueOrder());
        assertEquals(InterviewInvitationStatus.ACCEPTED, inv.getStatus());

        InterviewParticipant existing = new InterviewParticipant();
        existing.setId(77L);
        existing.setSession(session);
        existing.setStudent(student.getUser());
        existing.setStatus(InterviewParticipantStatus.WAITING);
        existing.setQueueOrder(3);
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(5L, 20L))
                .thenReturn(Optional.of(existing));

        var joinedAgain = service.joinByCode("ABCD2345", student);
        assertEquals(77L, joinedAgain.participantId());
        verify(participantRepository, times(1)).save(any());
    }

    @Test
    void joinByCodeBlocksCancelledSessionAndOwnerJoiningAsStudent() {
        UserPrincipal teacher = userPrincipal(10L, "TEACHER");
        InterviewSession cancelled = activeSession(6L, teacher.getUser(), "ZZZZ9999", InterviewSessionStatus.CANCELLED);
        when(sessionRepository.findByRoomCodeIgnoreCaseAndIsActiveTrue("ZZZZ9999"))
                .thenReturn(Optional.of(cancelled));
        assertThrows(BadRequestException.class, () -> service.joinByCode("ZZZZ9999", teacher));

        InterviewSession waiting = activeSession(7L, teacher.getUser(), "YYYY8888", InterviewSessionStatus.WAITING);
        when(sessionRepository.findByRoomCodeIgnoreCaseAndIsActiveTrue("YYYY8888"))
                .thenReturn(Optional.of(waiting));
        assertThrows(BadRequestException.class, () -> service.joinByCode("YYYY8888", teacher));
    }

    @Test
    void archiveRestoreAndSoftDeleteSessionWorkForOwner() {
        UserPrincipal teacher = userPrincipal(10L, "TEACHER");
        UserPrincipal student = userPrincipal(20L, "STUDENT");
        InterviewSession session = activeSession(8L, teacher.getUser(), "ARCH1234", InterviewSessionStatus.WAITING);

        when(sessionRepository.findByIdAndIsActiveTrue(8L)).thenReturn(Optional.of(session));
        when(sessionRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(8L))
                .thenReturn(List.of());

        assertThrows(AccessDeniedException.class, () -> service.setArchived(8L, true, student));
        assertThrows(AccessDeniedException.class, () -> service.deleteSession(8L, student));

        var archivedDto = service.setArchived(8L, true, teacher);
        assertTrue(archivedDto.archived());
        assertTrue(session.isArchivedFlag());

        var restoredDto = service.setArchived(8L, false, teacher);
        assertFalse(restoredDto.archived());
        assertFalse(session.isArchivedFlag());

        InterviewInvitation inv = new InterviewInvitation();
        inv.setId(91L);
        inv.setIsActive(true);
        InterviewParticipant part = new InterviewParticipant();
        part.setId(92L);
        part.setIsActive(true);
        when(invitationRepository.findAllBySession_IdAndIsActiveTrueOrderByCreatedAtDesc(8L))
                .thenReturn(List.of(inv));
        when(participantRepository.findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(8L))
                .thenReturn(List.of(part));

        service.deleteSession(8L, teacher);
        assertFalse(Boolean.TRUE.equals(session.getIsActive()));
        assertFalse(Boolean.TRUE.equals(inv.getIsActive()));
        assertFalse(Boolean.TRUE.equals(part.getIsActive()));
    }
}
