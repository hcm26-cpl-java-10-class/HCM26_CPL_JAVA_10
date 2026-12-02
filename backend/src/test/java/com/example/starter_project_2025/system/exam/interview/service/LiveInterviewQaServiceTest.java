package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.dto.EvaluateInterviewQuestionRequest;
import com.example.starter_project_2025.system.exam.interview.dto.SaveInterviewAnswerRequest;
import com.example.starter_project_2025.system.exam.interview.dto.SaveOverallEvaluationRequest;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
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
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LiveInterviewQaServiceTest {

    @Mock
    private InterviewSessionRepository sessionRepository;
    @Mock
    private InterviewSessionQuestionRepository questionRepository;
    @Mock
    private InterviewParticipantRepository participantRepository;
    @Mock
    private InterviewAnswerEvaluationRepository evaluationRepository;
    @Mock
    private QuestionRepository bankQuestionRepository;

    private LiveInterviewQaService service;

    @BeforeEach
    void setUp() {
        service = new LiveInterviewQaService(
                sessionRepository,
                questionRepository,
                participantRepository,
                evaluationRepository,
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

    @Test
    void studentCanSaveAnswerOnlyForPushedQuestionAndSeesTeacherCommentsAndNormalizedScore() {
        UserPrincipal teacher = userPrincipal(10L, "TEACHER");
        UserPrincipal student = userPrincipal(20L, "STUDENT");

        InterviewSession session = new InterviewSession();
        session.setId(1L);
        session.setTitle("System Design Interview");
        session.setOwner(teacher.getUser());
        session.setStatus(InterviewSessionStatus.IN_PROGRESS);
        session.setAllowQuestionNavigation(false);
        session.setIsActive(true);

        InterviewParticipant participant = new InterviewParticipant();
        participant.setId(50L);
        participant.setSession(session);
        participant.setStudent(student.getUser());
        participant.setStatus(InterviewParticipantStatus.IN_INTERVIEW);
        participant.setIsActive(true);

        InterviewSessionQuestion q1 = new InterviewSessionQuestion();
        q1.setId(100L);
        q1.setSession(session);
        q1.setQuestionText("Explain SOLID principles");
        q1.setQuestionType("ESSAY");
        q1.setEvaluationCriteria("Internal rubric hidden from students");
        q1.setMaxScore(BigDecimal.valueOf(20));
        q1.setDisplayOrder(1);
        q1.setIsActive(true);

        when(sessionRepository.findByIdAndIsActiveTrue(1L)).thenReturn(Optional.of(session));
        when(questionRepository.findByIdAndSession_IdAndIsActiveTrue(100L, 1L)).thenReturn(Optional.of(q1));
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(1L, 20L))
                .thenReturn(Optional.of(participant));
        when(evaluationRepository.findByParticipant_IdAndQuestion_IdAndIsActiveTrue(50L, 100L))
                .thenReturn(Optional.empty());

        // Locked until teacher activates question 100
        assertThrows(AccessDeniedException.class, () ->
                service.saveMyAnswer(1L, 100L, new SaveInterviewAnswerRequest("Draft", InterviewAnswerStatus.DRAFT), student));

        when(sessionRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        service.setActiveQuestion(1L, 100L, teacher);
        assertEquals(100L, session.getActiveQuestionId());

        InterviewAnswerEvaluation storedEval = new InterviewAnswerEvaluation();
        storedEval.setId(900L);
        storedEval.setParticipant(participant);
        storedEval.setQuestion(q1);
        storedEval.setIsActive(true);

        when(evaluationRepository.save(any())).thenAnswer(inv -> {
            InterviewAnswerEvaluation e = inv.getArgument(0);
            storedEval.setAnswerText(e.getAnswerText());
            storedEval.setAnswerStatus(e.getAnswerStatus());
            storedEval.setScore(e.getScore());
            storedEval.setFeedback(e.getFeedback());
            storedEval.setEvaluationStatus(e.getEvaluationStatus());
            return storedEval;
        });
        when(questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(1L))
                .thenReturn(List.of(q1));
        when(evaluationRepository.findAllByParticipant_IdAndIsActiveTrueOrderByIdAsc(50L))
                .thenReturn(List.of(storedEval));

        var afterAnswer = service.saveMyAnswer(
                1L,
                100L,
                new SaveInterviewAnswerRequest("Single responsibility, Open-closed...", InterviewAnswerStatus.SUBMITTED),
                student
        );
        assertEquals(1, afterAnswer.items().size());
        assertEquals("Single responsibility, Open-closed...", afterAnswer.items().get(0).answerText());
        assertEquals(InterviewAnswerStatus.SUBMITTED, afterAnswer.items().get(0).answerStatus());
        assertNull(afterAnswer.items().get(0).evaluationCriteria());

        // Reject score > maxScore
        when(participantRepository.findByIdAndSession_IdAndIsActiveTrue(50L, 1L))
                .thenReturn(Optional.of(participant));
        assertThrows(BadRequestException.class, () ->
                service.evaluateQuestion(1L, 50L, 100L,
                        new EvaluateInterviewQuestionRequest(BigDecimal.valueOf(25), "Too high", InterviewEvaluationStatus.GRADED),
                        teacher));

        // Grade 16/20 -> normalized 8.00/10 + comment visible to student
        when(evaluationRepository.findByParticipant_IdAndQuestion_IdAndIsActiveTrue(50L, 100L))
                .thenReturn(Optional.of(storedEval));
        when(participantRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        var graded = service.evaluateQuestion(
                1L,
                50L,
                100L,
                new EvaluateInterviewQuestionRequest(BigDecimal.valueOf(16), "Good clear examples", InterviewEvaluationStatus.GRADED),
                teacher
        );
        assertEquals(new BigDecimal("8.00"), graded.totalScore());
        assertEquals("Good clear examples", graded.items().get(0).feedback());

        service.saveOverallEvaluation(1L, 50L, new SaveOverallEvaluationRequest("Strong fundamentals"), teacher);

        var studentView = service.getMyQa(1L, student);
        assertEquals(new BigDecimal("8.00"), studentView.totalScore());
        assertEquals("Good clear examples", studentView.items().get(0).feedback());
        assertEquals("Strong fundamentals", studentView.overallFeedback());
        assertNull(studentView.items().get(0).evaluationCriteria());

        // Multi-push allows pushing multiple questions at once & exposes them in getMyQa
        InterviewSessionQuestion q2 = new InterviewSessionQuestion();
        q2.setId(101L);
        q2.setSession(session);
        q2.setQuestionText("Explain CAP theorem");
        q2.setQuestionType("ORAL");
        q2.setMaxScore(BigDecimal.valueOf(10));
        q2.setDisplayOrder(2);
        q2.setIsActive(true);
        when(questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(1L))
                .thenReturn(List.of(q1, q2));

        List<Long> pushed = service.setPushedQuestions(1L, List.of(100L, 101L), teacher);
        assertEquals(List.of(100L, 101L), pushed);
        assertEquals(List.of(100L, 101L), service.getMyQa(1L, student).pushedQuestionIds());
    }

    @Test
    void waitingStudentCannotSeeQuestionsEvenWhenAllowQuestionNavigationIsEnabled() {
        UserPrincipal teacher = userPrincipal(10L, "TEACHER");
        UserPrincipal student = userPrincipal(20L, "STUDENT");

        InterviewSession session = new InterviewSession();
        session.setId(2L);
        session.setTitle("Wait Lobby Guard");
        session.setOwner(teacher.getUser());
        session.setStatus(InterviewSessionStatus.IN_PROGRESS);
        session.setAllowQuestionNavigation(true);
        session.setActiveQuestionId(200L);
        session.setIsActive(true);

        InterviewParticipant waiting = new InterviewParticipant();
        waiting.setId(60L);
        waiting.setSession(session);
        waiting.setStudent(student.getUser());
        waiting.setStatus(InterviewParticipantStatus.WAITING);
        waiting.setIsActive(true);

        InterviewSessionQuestion q = new InterviewSessionQuestion();
        q.setId(200L);
        q.setSession(session);
        q.setQuestionText("Secret waiting question");
        q.setQuestionType("ORAL");
        q.setMaxScore(BigDecimal.TEN);
        q.setDisplayOrder(1);
        q.setIsActive(true);

        when(sessionRepository.findByIdAndIsActiveTrue(2L)).thenReturn(Optional.of(session));
        when(participantRepository.findBySession_IdAndStudent_IdAndIsActiveTrue(2L, 20L))
                .thenReturn(Optional.of(waiting));
        when(questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(2L))
                .thenReturn(List.of(q));
        when(evaluationRepository.findAllByParticipant_IdAndIsActiveTrueOrderByIdAsc(60L))
                .thenReturn(List.of());

        var view = service.getMyQa(2L, student);
        assertTrue(view.items().isEmpty());
        assertNull(view.activeQuestionId());
        assertTrue(view.pushedQuestionIds().isEmpty());
    }
}
