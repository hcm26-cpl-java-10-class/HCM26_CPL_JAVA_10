package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewInvitation;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewAnalysisStatus;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewStatus;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewAnswerRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewQuestionOptionDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationResultDTO;
import com.example.starter_project_2025.system.interview.repository.InterviewTypeRepository;
import com.example.starter_project_2025.system.interview.repository.RecordedInterviewInvitationRepository;
import com.example.starter_project_2025.system.interview.repository.RecordedInterviewScorecardRepository;
import com.example.starter_project_2025.system.notification.email.EmailOutboxService;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.question.core.domain.Difficulty;
import com.example.starter_project_2025.system.question.core.domain.Question;
import com.example.starter_project_2025.system.question.core.domain.QuestionOption;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.util.ReflectionTestUtils.setField;

@ExtendWith(MockitoExtension.class)
class RecordedInterviewServiceTest {

    private static final Long TENANT_ID = 10L;
    private static final Long INVITATION_ID = 20L;
    private static final Long ACTOR_ID = 30L;

    @Mock
    private RecordedInterviewInvitationRepository invitationRepository;
    @Mock
    private RecordedInterviewScorecardRepository scorecardRepository;
    @Mock
    private InterviewTypeRepository interviewTypeRepository;
    @Mock
    private QuestionRepository questionRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TenantRepository tenantRepository;
    @Mock
    private EmailOutboxService emailOutboxService;
    @Mock
    private ObjectMapper objectMapper;
    @Mock
    private InterviewAuditWriter auditWriter;
    @Mock
    private RecordedInterviewAiService aiService;

    @InjectMocks
    private RecordedInterviewService service;

    private User actor;
    private UserPrincipal principal;
    private RecordedInterviewInvitation invitation;
    @TempDir
    private Path tempDirectory;

    @BeforeEach
    void setUp() {
        actor = new User();
        actor.setId(ACTOR_ID);
        actor.setTenantId(TENANT_ID);
        actor.setIsActive(true);
        principal = new UserPrincipal(actor, List.of());

        Tenant tenant = new Tenant();
        tenant.setId(TENANT_ID);
        tenant.setActive(true);
        tenant.setIsActive(true);
        lenient().when(userRepository.findByIdAndIsActiveTrue(ACTOR_ID)).thenReturn(Optional.of(actor));
        lenient().when(tenantRepository.findById(TENANT_ID)).thenReturn(Optional.of(tenant));

        invitation = new RecordedInterviewInvitation();
        invitation.setId(INVITATION_ID);
        invitation.setTenantId(TENANT_ID);
        invitation.setRecipientName("Student One");
        invitation.setRecipientEmail("student@example.com");
        invitation.setInterviewTypeNameSnapshot("Practice interview");
        invitation.setStatus(RecordedInterviewStatus.EXPIRED);
        invitation.setTokenExpiresAt(Instant.now().plusSeconds(60));
        invitation.setIsActive(true);
        lenient().when(invitationRepository.findByIdAndTenantId(INVITATION_ID, TENANT_ID))
                .thenReturn(Optional.of(invitation));
        lenient().when(scorecardRepository.findByInvitation_Id(INVITATION_ID)).thenReturn(Optional.empty());
        lenient().when(invitationRepository.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void archivesCancelledInvitationWithoutDeletingItsRecord() {
        service.archiveInvitation(INVITATION_ID, principal);

        assertFalse(invitation.getIsActive());
        verify(invitationRepository).saveAndFlush(invitation);
        verify(auditWriter).write(
                eq(TENANT_ID), isNull(), eq(ACTOR_ID), eq("RECORDED_INVITATION_ARCHIVED"), any(), any());
    }

    @Test
    void refusesToArchiveAnInvitationThatWasPreviouslySubmitted() {
        invitation.setSubmittedAt(Instant.now());

        assertThrows(ConflictException.class, () -> service.archiveInvitation(INVITATION_ID, principal));

        verify(invitationRepository, never()).saveAndFlush(any());
        verify(auditWriter, never()).write(
                eq(TENANT_ID), isNull(), eq(ACTOR_ID), any(), any(), any());
    }

    @Test
    void requiresCancellationBeforeArchivingAnActiveInvitation() {
        invitation.setStatus(RecordedInterviewStatus.INVITED);

        assertThrows(ConflictException.class, () -> service.archiveInvitation(INVITATION_ID, principal));

        verify(invitationRepository, never()).saveAndFlush(any());
    }

    @Test
    void savesSubmittedAnswerEvenWhenStudentLeavesItBlank() {
        setField(service, "objectMapper", new ObjectMapper().findAndRegisterModules());
        invitation.setStatus(RecordedInterviewStatus.RECORDING);
        invitation.setInterviewStartedAt(Instant.now());
        invitation.setQuestionsSnapshot("[\"Explain dependency injection.\"]");
        when(invitationRepository.findByIdAndTenantIdAndRecipientUser_IdAndIsActiveTrue(
                INVITATION_ID, TENANT_ID, ACTOR_ID))
                .thenReturn(Optional.of(invitation));

        RecordedInterviewAnswerRequest saved = service.saveAnswerMine(
                INVITATION_ID, new RecordedInterviewAnswerRequest(1, "", true), principal);

        assertEquals(1, saved.questionNumber());
        assertEquals("", saved.answer());
        assertTrue(saved.submitted());
        assertTrue(invitation.getAnswersJson().contains("\"submitted\":true"));
        verify(invitationRepository).saveAndFlush(invitation);
    }

    @Test
    void savesFirstAnswerAndPreservesSubmittedAnswersAcrossLaterSaves() {
        setField(service, "objectMapper", new ObjectMapper().findAndRegisterModules());
        invitation.setStatus(RecordedInterviewStatus.RECORDING);
        invitation.setInterviewStartedAt(Instant.now());
        invitation.setQuestionsSnapshot("[\"First question\", \"Second question\"]");
        when(invitationRepository.findByIdAndTenantIdAndRecipientUser_IdAndIsActiveTrue(
                INVITATION_ID, TENANT_ID, ACTOR_ID))
                .thenReturn(Optional.of(invitation));

        service.saveAnswerMine(INVITATION_ID, new RecordedInterviewAnswerRequest(1, "First answer", true), principal);
        service.saveAnswerMine(INVITATION_ID, new RecordedInterviewAnswerRequest(2, "Second answer", true), principal);
        RecordedInterviewAnswerRequest lateDraft = service.saveAnswerMine(
                INVITATION_ID, new RecordedInterviewAnswerRequest(1, "stale draft", false), principal);

        assertEquals("First answer", lateDraft.answer());
        assertTrue(lateDraft.submitted());
        assertTrue(invitation.getAnswersJson().contains("First answer"));
        assertTrue(invitation.getAnswersJson().contains("Second answer"));
        assertFalse(invitation.getAnswersJson().contains("stale draft"));
    }

    @Test
    void recordsFirstAndLaterViolationsUntilTheConfiguredLimit() {
        setField(service, "objectMapper", new ObjectMapper().findAndRegisterModules());
        invitation.setStatus(RecordedInterviewStatus.RECORDING);
        invitation.setInterviewStartedAt(Instant.now());
        invitation.setViolationLimit(3);
        when(invitationRepository.findByIdAndTenantIdAndRecipientUser_IdAndIsActiveTrue(
                INVITATION_ID, TENANT_ID, ACTOR_ID)).thenReturn(Optional.of(invitation));

        RecordedInterviewViolationRequest request = new RecordedInterviewViolationRequest("TAB_SWITCH");
        RecordedInterviewViolationResultDTO first = service.recordViolationMine(INVITATION_ID, request, principal);
        RecordedInterviewViolationResultDTO second = service.recordViolationMine(INVITATION_ID, request, principal);
        RecordedInterviewViolationResultDTO third = service.recordViolationMine(INVITATION_ID, request, principal);

        assertEquals(1, first.violationCount());
        assertFalse(first.shouldTerminate());
        assertEquals(2, second.violationCount());
        assertFalse(second.shouldTerminate());
        assertEquals(3, third.violationCount());
        assertTrue(third.shouldTerminate());
        assertEquals(3, invitation.getFocusViolationCount());
        assertTrue(invitation.getViolationEventsJson().contains("TAB_SWITCH"));
    }

    @Test
    void questionLibraryReturnsEveryQuestionTypeWithoutAnswerKeys() {
        Question essay = question(1L, QuestionType.ESSAY, "Explain dependency injection.");
        Question multipleChoice = question(2L, QuestionType.MULTIPLE_CHOICE, "Which option is correct?");
        QuestionOption correctOption = new QuestionOption();
        correctOption.setContent("Choice A");
        correctOption.setCorrect(true);
        QuestionOption otherOption = new QuestionOption();
        otherOption.setContent("Choice B");
        otherOption.setCorrect(false);
        multipleChoice.setOptions(List.of(correctOption, otherOption));
        Question coding = question(3L, QuestionType.CODING, "Implement a string reversal method.");
        when(questionRepository.findAll(
                org.mockito.ArgumentMatchers.<Specification<Question>>any(),
                any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(essay, multipleChoice, coding)));

        List<RecordedInterviewQuestionOptionDTO> results = service.searchQuestionLibrary(null, principal);

        assertEquals(
                List.of(QuestionType.ESSAY, QuestionType.MULTIPLE_CHOICE, QuestionType.CODING),
                results.stream().map(RecordedInterviewQuestionOptionDTO::type).toList());
        assertEquals(List.of(), results.get(0).options());
        assertEquals(List.of("Choice A", "Choice B"), results.get(1).options());
        assertEquals(List.of(), results.get(2).options());
    }

    @Test
    void restoresArchivedCancelledInvitationToTheActiveList() {
        invitation.setIsActive(false);

        service.restoreArchivedInvitation(INVITATION_ID, principal);

        assertTrue(invitation.getIsActive());
        verify(invitationRepository).saveAndFlush(invitation);
        verify(auditWriter).write(
                eq(TENANT_ID), isNull(), eq(ACTOR_ID), eq("RECORDED_INVITATION_RESTORED"), any(), any());
    }

    @Test
    void retentionDeletesExpiredVideoWithoutExpiringSubmittedInterview() throws Exception {
        String fileName = UUID.randomUUID() + ".webm";
        Path recording = tempDirectory.resolve(fileName);
        Files.write(recording, new byte[]{1, 2, 3});
        setField(service, "storagePath", tempDirectory.toString());
        invitation.setStatus(RecordedInterviewStatus.SUBMITTED);
        invitation.setRecordingFileName(fileName);
        invitation.setVideoExpiresAt(Instant.now().minusSeconds(1));
        invitation.setTranscriptSnapshot("[{\"answer\":\"saved transcript\"}]");
        invitation.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.COMPLETED);

        when(invitationRepository.findAllByStatusAndTokenExpiresAtBefore(
                eq(RecordedInterviewStatus.INVITED), any(Instant.class))).thenReturn(List.of());
        when(invitationRepository.findAllByStatusAndTokenExpiresAtBefore(
                eq(RecordedInterviewStatus.RECORDING), any(Instant.class))).thenReturn(List.of());
        when(invitationRepository.findAllByStatusAndVideoExpiresAtBefore(
                eq(RecordedInterviewStatus.SUBMITTED), any(Instant.class))).thenReturn(List.of(invitation));

        int processed = service.expireInvitationsAndDeleteVideos();

        assertEquals(1, processed);
        assertEquals(RecordedInterviewStatus.SUBMITTED, invitation.getStatus());
        assertEquals("[{\"answer\":\"saved transcript\"}]", invitation.getTranscriptSnapshot());
        assertTrue(invitation.getRecordingFileName() == null);
        assertFalse(Files.exists(recording));
        verify(auditWriter).write(
                eq(TENANT_ID), isNull(), isNull(), eq("RECORDED_VIDEO_AUTO_DELETED"), any(), any());
    }

    @Test
    void retentionRemovesExpiredVideoAndStopsPendingAnalysis() throws Exception {
        String fileName = UUID.randomUUID() + ".webm";
        Path recording = tempDirectory.resolve(fileName);
        Files.write(recording, new byte[]{1, 2, 3});
        setField(service, "storagePath", tempDirectory.toString());
        invitation.setStatus(RecordedInterviewStatus.SUBMITTED);
        invitation.setRecordingFileName(fileName);
        invitation.setVideoExpiresAt(Instant.now().minusSeconds(1));
        invitation.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.RETRY_WAIT);

        when(invitationRepository.findAllByStatusAndTokenExpiresAtBefore(
                eq(RecordedInterviewStatus.INVITED), any(Instant.class))).thenReturn(List.of());
        when(invitationRepository.findAllByStatusAndTokenExpiresAtBefore(
                eq(RecordedInterviewStatus.RECORDING), any(Instant.class))).thenReturn(List.of());
        when(invitationRepository.findAllByStatusAndVideoExpiresAtBefore(
                eq(RecordedInterviewStatus.SUBMITTED), any(Instant.class))).thenReturn(List.of(invitation));

        int processed = service.expireInvitationsAndDeleteVideos();

        assertEquals(1, processed);
        assertEquals(RecordedInterviewStatus.SUBMITTED, invitation.getStatus());
        assertEquals(RecordedInterviewAnalysisStatus.FAILED, invitation.getAiAnalysisStatus());
        assertFalse(Files.exists(recording));
        verify(auditWriter).write(
                eq(TENANT_ID), isNull(), isNull(), eq("RECORDED_VIDEO_AUTO_DELETED"), any(), any());
    }

    @Test
    void reviewerWhoIsNeitherCreatorNorAssignedCannotReadScorecard() {
        User creator = new User();
        creator.setId(40L);
        invitation.setInvitedBy(creator);
        invitation.setStatus(RecordedInterviewStatus.SUBMITTED);

        assertThrows(org.springframework.security.access.AccessDeniedException.class,
                () -> service.getScorecard(INVITATION_ID, principal));
    }

    @Test
    void claimsAiAnalysisJobAndIncrementsAttemptCount() {
        invitation.setStatus(RecordedInterviewStatus.SUBMITTED);
        invitation.setAiProcessingConsentAt(Instant.now());
        invitation.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.QUEUED);
        when(invitationRepository.findNextAnalysisJobs(
                eq(RecordedInterviewStatus.SUBMITTED),
                eq(RecordedInterviewAnalysisStatus.QUEUED),
                eq(RecordedInterviewAnalysisStatus.RETRY_WAIT),
                eq(RecordedInterviewAnalysisStatus.PROCESSING),
                any(Instant.class),
                any())).thenReturn(List.of(invitation));

        Long claimedId = service.claimNextAnalysisJob();

        assertEquals(INVITATION_ID, claimedId);
        assertEquals(RecordedInterviewAnalysisStatus.PROCESSING, invitation.getAiAnalysisStatus());
        assertEquals(1, invitation.getAiAnalysisAttempts());
        assertTrue(invitation.getAiAnalysisLeaseExpiresAt().isAfter(Instant.now()));
    }

    @Test
    void transcriptPreviewRequiresAiConsentBeforeCallingGemini() {
        invitation.setStatus(RecordedInterviewStatus.RECORDING);
        invitation.setTokenExpiresAt(Instant.now().plusSeconds(60));
        invitation.setRecordingFileName(UUID.randomUUID() + ".webm");
        invitation.setUploadedChunks(1);
        when(invitationRepository.findByIdAndTenantIdAndRecipientUser_IdAndIsActiveTrue(
                eq(INVITATION_ID), eq(TENANT_ID), eq(ACTOR_ID))).thenReturn(Optional.of(invitation));

        assertThrows(BadRequestException.class,
                () -> service.previewTranscriptMine(INVITATION_ID, principal));

        verify(aiService, never()).transcribe(any(Path.class), any());
    }

    private Question question(Long id, QuestionType type, String content) {
        Question question = new Question();
        question.setId(id);
        question.setContent(content);
        question.setType(type);
        question.setDifficulty(Difficulty.EASY);
        question.setTopic("java");
        question.setIsActive(true);
        return question;
    }
}
