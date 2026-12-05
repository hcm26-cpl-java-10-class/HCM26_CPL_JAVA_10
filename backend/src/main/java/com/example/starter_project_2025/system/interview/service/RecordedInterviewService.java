package com.example.starter_project_2025.system.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.domain.InterviewCompetency;
import com.example.starter_project_2025.system.interview.domain.InterviewQuestion;
import com.example.starter_project_2025.system.interview.domain.InterviewType;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewAnalysisStatus;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewInvitation;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewScorecard;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewStatus;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewAnalysisDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewAnswerRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationResultDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewCreateRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewInvitationCreateRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewPublicDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewQuestionOptionDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewRecipientPageDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewReviewerPageDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewScorecardDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewScorecardRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewTranscriptPreviewDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewUserOptionDTO;
import com.example.starter_project_2025.system.interview.repository.RecordedInterviewScorecardRepository;
import com.example.starter_project_2025.system.interview.repository.InterviewTypeRepository;
import com.example.starter_project_2025.system.interview.repository.RecordedInterviewInvitationRepository;
import com.example.starter_project_2025.system.question.core.domain.Question;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import com.example.starter_project_2025.system.notification.NotificationCategory;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.notification.email.EmailOutboxService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.channels.FileChannel;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.Duration;
import java.time.temporal.ChronoUnit;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class RecordedInterviewService {

    private static final long MAX_VIDEO_BYTES = 250L * 1024 * 1024;
    private static final long MAX_CHUNK_BYTES = 8L * 1024 * 1024;
    private static final int MAX_VIOLATIONS = 5;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final ConcurrentHashMap<Long, Object> UPLOAD_LOCKS = new ConcurrentHashMap<>();

    private final RecordedInterviewInvitationRepository invitationRepository;
    private final RecordedInterviewScorecardRepository scorecardRepository;
    private final InterviewTypeRepository interviewTypeRepository;
    private final QuestionRepository questionRepository;
    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final EmailOutboxService emailOutboxService;
    private final ObjectMapper objectMapper;
    private final InterviewAuditWriter auditWriter;
    private final RecordedInterviewAiService aiService;
    @Autowired(required = false)
    private NotificationService notificationService;

    @Value("${app.frontend-domain:http://localhost:5173}")
    private String frontendUrl;
    @Value("${app.interview.recordings.storage-path:./data/mock-interview-recordings}")
    private String storagePath;

    @Transactional
    public List<RecordedInterviewDTO> createInvitations(
            RecordedInterviewCreateRequest request, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        InterviewType type = interviewTypeRepository.findByIdAndTenantId(request.interviewTypeId(), tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview type not found"));
        List<RecordedInterviewInvitationCreateRequest.Recipient> recipients = request.recipients().stream()
                .map(item -> new RecordedInterviewInvitationCreateRequest.Recipient(
                        item.userId(), item.email(), item.name()))
                .toList();
        Instant now = Instant.now();
        return createInvitationsForType(type, type.getName(), recipients, actor, tenantId, null,
                now, now.plus(30, ChronoUnit.DAYS), 45, 5, false);
    }

    @Transactional(readOnly = true)
    public List<RecordedInterviewQuestionOptionDTO> searchQuestionLibrary(String search, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireActiveTenant(actor);
        String query = search == null ? "" : search.trim().toLowerCase(Locale.ROOT);
        Specification<Question> spec = (root, criteriaQuery, builder) -> builder.and(
                builder.isTrue(root.get("isActive")),
                builder.isNull(root.get("sourceQuestionId")),
                builder.isNull(root.get("examId")),
                builder.or(
                        builder.isNull(root.get("source")),
                        builder.notEqual(root.get("source"), "AI_GENERATED")),
                builder.or(
                        builder.isNull(root.get("isAiGenerated")),
                        builder.isFalse(root.get("isAiGenerated"))),
                query.isBlank()
                        ? builder.conjunction()
                        : builder.like(builder.lower(root.get("content")), "%" + query + "%"));
        return questionRepository.findAll(spec, PageRequest.of(0, 100, Sort.by(Sort.Direction.DESC, "createdAt")))
                .map(question -> new RecordedInterviewQuestionOptionDTO(
                        question.getId(),
                        question.getContent(),
                        question.getType(),
                        question.getDifficulty(),
                        question.getTopic(),
                        question.getType() == QuestionType.MULTIPLE_CHOICE
                                ? question.getOptions().stream()
                                        .map(option -> option.getContent().trim())
                                        .filter(option -> !option.isEmpty())
                                        .toList()
                                : List.of()))
                .toList();
    }

    @Transactional
    public List<RecordedInterviewDTO> createQuestionInvitations(
            RecordedInterviewInvitationCreateRequest request, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        String title = request.title().trim();
        if (title.isEmpty()) throw new BadRequestException("Enter an interview invitation title.");
        Instant now = Instant.now();
        if (request.startsAt().isBefore(now.minusSeconds(30)) || !request.expiresAt().isAfter(request.startsAt())) {
            throw new BadRequestException("The start time must be now or later, and expiry must be after the start.");
        }

        List<String> prompts = new ArrayList<>();
        Set<Long> selectedQuestionIds = new HashSet<>();
        for (RecordedInterviewInvitationCreateRequest.QuestionSource item : request.questions()) {
            if (item == null || (item.questionBankId() == null) == (item.prompt() == null || item.prompt().isBlank())) {
                throw new BadRequestException("Choose a question from the library or enter a custom question.");
            }
            if (item.questionBankId() != null) {
                if (!selectedQuestionIds.add(item.questionBankId())) {
                    throw new BadRequestException("The same question cannot be selected more than once.");
                }
                Question question = questionRepository.findById(item.questionBankId())
                        .filter(this::isInterviewQuestion)
                        .orElseThrow(() -> new ResourceNotFoundException(
                                "A selected question is no longer available in the question library."));
                prompts.add(interviewPrompt(question));
            } else {
                String prompt = item.prompt().trim();
                if (prompt.length() > 2000) {
                    throw new BadRequestException("Each custom question is limited to 2,000 characters.");
                }
                prompts.add(prompt);
            }
        }
        if (prompts.isEmpty() || prompts.size() > 50) {
            throw new BadRequestException("An interview invitation must contain between 1 and 50 questions.");
        }

        User assignedReviewer = resolveReviewer(request.reviewerUserId(), tenantId);
        InterviewType backingType = createInvitationBackingType(title, prompts, tenantId);
        return createInvitationsForType(
                backingType, title, request.recipients(), actor, tenantId, assignedReviewer,
                request.startsAt(), request.expiresAt(), request.durationMinutes(),
                request.violationLimit(), true);
    }

    private List<RecordedInterviewDTO> createInvitationsForType(
            InterviewType type,
            String displayName,
            List<RecordedInterviewInvitationCreateRequest.Recipient> recipients,
            User actor,
            Long tenantId,
            User assignedReviewer,
            Instant startsAt,
            Instant expiresAt,
            Integer durationMinutes,
            Integer violationLimit,
            boolean questionScoringEnabled) {
        List<RecordedInterviewDTO> results = new ArrayList<>();
        String batchId = "recorded-interview-" + UUID.randomUUID();
        for (RecordedInterviewInvitationCreateRequest.Recipient recipient : recipients) {
            User target = resolveRecipient(recipient, tenantId);
            String email = (target == null ? recipient.email() : target.getEmail()).trim();
            String name = target == null
                    ? (recipient.name() == null || recipient.name().isBlank() ? email : recipient.name().trim())
                    : target.getFullName();
            String token = newToken();
            RecordedInterviewInvitation invitation = new RecordedInterviewInvitation();
            invitation.setTenantId(tenantId);
            invitation.setInterviewType(type);
            invitation.setInterviewTypeNameSnapshot(displayName);
            invitation.setQuestionsSnapshot(serializeQuestions(type));
            invitation.setRubricSnapshot(serializeRubric(type));
            invitation.setRecipientUser(target);
            invitation.setRecipientName(name);
            invitation.setRecipientEmail(email);
            invitation.setInvitedBy(actor);
            invitation.setAssignedReviewer(assignedReviewer);
            invitation.setTokenHash(hash(token));
            invitation.setStatus(RecordedInterviewStatus.INVITED);
            invitation.setTokenExpiresAt(expiresAt);
            invitation.setStartsAt(startsAt);
            invitation.setDurationMinutes(durationMinutes);
            invitation.setViolationLimit(violationLimit);
            invitation.setQuestionScoringEnabled(questionScoringEnabled);
            invitation.setUploadedChunks(0);
            invitation = invitationRepository.saveAndFlush(invitation);

            RecordedInterviewScorecard scorecard = new RecordedInterviewScorecard();
            scorecard.setInvitation(invitation);
            scorecard.setScoresJson(serializeScores(initialScoreValues(type)));
            scorecardRepository.saveAndFlush(scorecard);

            String emailStatus;
            if (target != null) {
                if (notificationService != null) {
                    notificationService.createOnce(target.getId(), "recorded.interview.invitation." + invitation.getId(),
                            "New recorded mock interview", "You have a recorded interview to complete: " + displayName,
                            "/student/mock-interviews/recorded/" + invitation.getId());
                }
                emailStatus = "IN_APP";
            } else {
                String link = frontendUrl.replaceAll("/+$", "") + "/mock-interviews/record/" + token;
                String safeTypeName = displayName.replaceAll("[\\r\\n]+", " ").trim();
                String subject = "Invitation: " + safeTypeName + " interview practice";
                String body = "<p>Hello " + escapeHtml(name) + ",</p>"
                        + "<p>You are invited to complete a recorded interview practice for <strong>"
                        + escapeHtml(displayName) + "</strong>.</p>"
                        + "<p>Open your individual interview link: <a href=\"" + escapeHtml(link)
                        + "\">Start interview</a></p>"
                        + "<p>Your submitted video is available to authorized interview reviewers for 30 days.</p>";
                emailOutboxService.enqueue(new EmailOutboxService.EnqueueCommand(
                        tenantId,
                        "recorded-interview:" + invitation.getId(),
                        batchId,
                        null,
                        email,
                        NotificationCategory.SYSTEM,
                        "RECORDED_INTERVIEW_INVITATION",
                        1,
                        "RECORDED_INTERVIEW:" + invitation.getId(),
                        subject,
                        body,
                        actor.getId(),
                        false));
                emailStatus = "QUEUED";
            }
            results.add(toDTO(invitation, emailStatus, actor.getId()));
        }
        return results;
    }

    @Transactional(readOnly = true)
    public List<RecordedInterviewDTO> list(UserPrincipal principal, boolean archived) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        return toDTOs(invitationRepository.findAllByTenantIdAndIsActiveOrderByCreatedAtDesc(
                tenantId, !archived), null, actor.getId());
    }

    @Transactional(readOnly = true)
    public RecordedInterviewRecipientPageDTO recipientOptions(
            String search, int page, int size, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        if (page < 0 || size < 1 || size > 100) {
            throw new BadRequestException("Recipient search page must be non-negative and page size must be 1 to 100.");
        }
        String query = trimToNull(search);
        Page<User> matches = userRepository.searchActiveStudentsByTenantId(
                tenantId,
                query == null ? null : query.toLowerCase(Locale.ROOT),
                PageRequest.of(page, size, Sort.by("firstName").ascending()
                        .and(Sort.by("lastName").ascending())
                        .and(Sort.by("id").ascending())));
        List<InterviewUserOptionDTO> recipients = matches.getContent().stream()
                .map(user -> new InterviewUserOptionDTO(user.getId(), user.getFullName(), user.getEmail()))
                .toList();
        return new RecordedInterviewRecipientPageDTO(
                recipients, matches.getNumber(), matches.getSize(),
                matches.getTotalElements(), matches.getTotalPages());
    }

    @Transactional(readOnly = true)
    public RecordedInterviewReviewerPageDTO reviewerOptions(
            String search, int page, int size, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        if (page < 0 || size < 1 || size > 100) {
            throw new BadRequestException("Reviewer search page must be non-negative and page size must be 1 to 100.");
        }
        String query = trimToNull(search);
        Page<User> matches = userRepository.searchActiveInterviewReviewersByTenantId(
                tenantId,
                query == null ? null : query.toLowerCase(Locale.ROOT),
                PageRequest.of(page, size, Sort.by("firstName").ascending()
                        .and(Sort.by("lastName").ascending())
                        .and(Sort.by("id").ascending())));
        List<InterviewUserOptionDTO> reviewers = matches.getContent().stream()
                .map(user -> new InterviewUserOptionDTO(user.getId(), user.getFullName(), user.getEmail()))
                .toList();
        return new RecordedInterviewReviewerPageDTO(
                reviewers, matches.getNumber(), matches.getSize(),
                matches.getTotalElements(), matches.getTotalPages());
    }

    @Transactional(readOnly = true)
    public List<RecordedInterviewDTO> mine(UserPrincipal principal) {
        User actor = requireActor(principal);
        requireActiveTenant(actor);
        return toDTOs(invitationRepository.findAllByRecipientUser_IdAndIsActiveTrueOrderByCreatedAtDesc(
                actor.getId()), "IN_APP", actor.getId());
    }

    @Transactional(readOnly = true)
    public RecordedInterviewPublicDTO getMine(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        if (invite.getStatus() == RecordedInterviewStatus.SUBMITTED || hasPublishedFeedback(invite)) return publicDTO(invite);
        ensureTokenUsable(invite);
        return publicDTO(invite);
    }

    @Transactional
    public RecordedInterviewPublicDTO consentMine(Long id, UserPrincipal principal) {
        return consentMine(id, principal, false);
    }

    @Transactional
    public RecordedInterviewPublicDTO consentMine(Long id, UserPrincipal principal, boolean aiProcessingConsent) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        resetForConsent(invite);
        if (aiProcessingConsent) {
            invite.setAiProcessingConsentAt(Instant.now());
            invitationRepository.saveAndFlush(invite);
        }
        return publicDTO(invite);
    }

    @Transactional
    public RecordedInterviewAnswerRequest saveAnswerMine(
            Long id, RecordedInterviewAnswerRequest request, UserPrincipal principal) {
        return saveAnswer(findOwnedInvitation(id, principal), request);
    }

    @Transactional
    public RecordedInterviewViolationResultDTO recordViolationMine(
            Long id, RecordedInterviewViolationRequest request, UserPrincipal principal) {
        return recordViolation(findOwnedInvitation(id, principal), request);
    }

    public RecordedInterviewTranscriptPreviewDTO previewTranscriptMine(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invitation = findOwnedInvitation(id, principal);
        ensureTokenUsable(invitation);
        return previewTranscript(invitation);
    }

    @Transactional
    public void appendMineChunk(Long id, int chunkIndex, MultipartFile chunk, UserPrincipal principal) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        appendChunk(invite, chunkIndex, chunk);
    }

    @Transactional
    public RecordedInterviewPublicDTO submitMine(Long id, UserPrincipal principal) {
        return submitMine(id, principal, 0);
    }

    @Transactional
    public RecordedInterviewPublicDTO submitMine(Long id, UserPrincipal principal, int focusViolationCount) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        return submitInvitation(invite, focusViolationCount, false);
    }

    @Transactional
    public RecordedInterviewPublicDTO submitMine(
            Long id, UserPrincipal principal, int focusViolationCount, boolean terminatedForViolation) {
        RecordedInterviewInvitation invite = findOwnedInvitation(id, principal);
        return submitInvitation(invite, focusViolationCount, terminatedForViolation);
    }

    @Transactional
    public RecordedInterviewScorecardDTO getScorecard(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invitation = findReviewerInvitation(id, principal);
        return toScorecardDTO(getOrCreateScorecard(invitation));
    }

    @Transactional(readOnly = true)
    public RecordedInterviewAnalysisDTO getAnalysis(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invitation = findReviewerInvitation(id, principal);
        if (invitation.getAiSuggestionsSnapshot() == null) {
            throw new ResourceNotFoundException("AI transcript and suggestions are not available yet.");
        }
        try {
            return objectMapper.readValue(
                    invitation.getAiSuggestionsSnapshot(), RecordedInterviewAnalysisDTO.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read the recorded interview AI analysis", e);
        }
    }

    @Transactional
    public RecordedInterviewDTO analyze(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invitation = findReviewerInvitation(id, principal);
        if (invitation.getAiProcessingConsentAt() == null) {
            throw new BadRequestException("The student has not consented to AI processing of the recording.");
        }
        if (invitation.getRecordingFileName() == null
                || invitation.getVideoExpiresAt() == null
                || !invitation.getVideoExpiresAt().isAfter(Instant.now())) {
            throw new BadRequestException("The submitted video has expired or is no longer available.");
        }
        if (invitation.getAiAnalysisStatus() == RecordedInterviewAnalysisStatus.COMPLETED
                || invitation.getAiAnalysisStatus() == RecordedInterviewAnalysisStatus.QUEUED
                || invitation.getAiAnalysisStatus() == RecordedInterviewAnalysisStatus.PROCESSING
                || invitation.getAiAnalysisStatus() == RecordedInterviewAnalysisStatus.RETRY_WAIT) {
            return toDTO(invitation, null);
        }
        invitation.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.QUEUED);
        invitation.setAiAnalysisAttempts(0);
        invitation.setAiAnalysisNextAttemptAt(null);
        invitation.setAiAnalysisLeaseExpiresAt(null);
        invitation.setAiAnalysisError(null);
        invitationRepository.saveAndFlush(invitation);
        return toDTO(invitation, null);
    }

    @Transactional
    public Long claimNextAnalysisJob() {
        Instant now = Instant.now();
        List<RecordedInterviewInvitation> candidates = invitationRepository.findNextAnalysisJobs(
                RecordedInterviewStatus.SUBMITTED,
                RecordedInterviewAnalysisStatus.QUEUED,
                RecordedInterviewAnalysisStatus.RETRY_WAIT,
                RecordedInterviewAnalysisStatus.PROCESSING,
                now,
                PageRequest.of(0, 1));
        if (candidates.isEmpty()) return null;
        RecordedInterviewInvitation invitation = candidates.get(0);
        invitation.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.PROCESSING);
        invitation.setAiAnalysisAttempts(
                (invitation.getAiAnalysisAttempts() == null ? 0 : invitation.getAiAnalysisAttempts()) + 1);
        invitation.setAiAnalysisNextAttemptAt(null);
        invitation.setAiAnalysisLeaseExpiresAt(now.plus(Duration.ofMinutes(15)));
        invitation.setAiAnalysisError(null);
        invitationRepository.saveAndFlush(invitation);
        return invitation.getId();
    }

    @Transactional(readOnly = true)
    public AnalysisRequest loadAnalysisRequest(Long id) {
        RecordedInterviewInvitation invitation = invitationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        if (invitation.getStatus() != RecordedInterviewStatus.SUBMITTED
                || invitation.getAiAnalysisStatus() != RecordedInterviewAnalysisStatus.PROCESSING
                || invitation.getAiProcessingConsentAt() == null
                || invitation.getRecordingFileName() == null) {
            throw new ConflictException("The AI analysis job is no longer available.");
        }
        List<RecordedInterviewAiService.RubricItem> rubric = readRubric(invitation).stream()
                .map(item -> new RecordedInterviewAiService.RubricItem(
                        item.name(), item.description(), item.weight(), item.maxScore()))
                .toList();
        return new AnalysisRequest(
                recordingPath(invitation.getRecordingFileName()),
                questions(invitation),
                rubric,
                invitation.getFocusViolationCount() == null ? 0 : invitation.getFocusViolationCount());
    }

    @Transactional
    public void completeAnalysis(Long id, RecordedInterviewAnalysisDTO analysis) {
        RecordedInterviewInvitation invitation = invitationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        if (invitation.getAiAnalysisStatus() != RecordedInterviewAnalysisStatus.PROCESSING) return;
        RecordedInterviewAnalysisDTO savedAnalysis = new RecordedInterviewAnalysisDTO(
                analysis.transcripts(),
                analysis.proposals(),
                analysis.overallFeedbackSuggestion(),
                analysis.recommendationSuggestion(),
                analysis.model(),
                Instant.now(),
                invitation.getFocusViolationCount() == null ? 0 : invitation.getFocusViolationCount());
        try {
            invitation.setTranscriptSnapshot(objectMapper.writeValueAsString(savedAnalysis.transcripts()));
            invitation.setAiSuggestionsSnapshot(objectMapper.writeValueAsString(savedAnalysis));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not save the recorded interview AI analysis", e);
        }
        invitation.setAiModelSnapshot(savedAnalysis.model());
        invitation.setAiAnalyzedAt(savedAnalysis.analyzedAt());
        invitation.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.COMPLETED);
        invitation.setAiAnalysisLeaseExpiresAt(null);
        invitation.setAiAnalysisNextAttemptAt(null);
        invitation.setAiAnalysisError(null);
        invitationRepository.saveAndFlush(invitation);
    }

    @Transactional
    public void failAnalysis(Long id, RuntimeException failure) {
        RecordedInterviewInvitation invitation = invitationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        if (invitation.getAiAnalysisStatus() != RecordedInterviewAnalysisStatus.PROCESSING) return;
        int attempts = invitation.getAiAnalysisAttempts() == null ? 1 : invitation.getAiAnalysisAttempts();
        invitation.setAiAnalysisError(aiFailureMessage(failure));
        invitation.setAiAnalysisLeaseExpiresAt(null);
        if (attempts < 3) {
            long delayMinutes = attempts == 1 ? 1 : 5;
            invitation.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.RETRY_WAIT);
            invitation.setAiAnalysisNextAttemptAt(Instant.now().plus(Duration.ofMinutes(delayMinutes)));
        } else {
            invitation.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.FAILED);
            invitation.setAiAnalysisNextAttemptAt(null);
        }
        invitationRepository.saveAndFlush(invitation);
    }

    public record AnalysisRequest(
            Path video,
            List<String> questions,
            List<RecordedInterviewAiService.RubricItem> rubric,
            int focusViolationCount
    ) { }

    @Transactional
    public void cancelInvitation(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invitation = invitationRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        if (invitation.getStatus() == RecordedInterviewStatus.SUBMITTED) {
            throw new ConflictException("A submitted interview cannot be cancelled.");
        }
        if (invitation.getStatus() == RecordedInterviewStatus.CANCELLED
                || invitation.getStatus() == RecordedInterviewStatus.EXPIRED) return;
        RecordedInterviewDTO before = toDTO(invitation, null);
        deletePartial(invitation);
        invitation.setStatus(RecordedInterviewStatus.CANCELLED);
        invitation.setTokenExpiresAt(Instant.now());
        invitation.setRecordingFileName(null);
        invitation.setRecordingSizeBytes(null);
        invitation.setUploadedChunks(0);
        invitationRepository.saveAndFlush(invitation);
        auditWriter.write(tenantId, null, actor.getId(), "RECORDED_INVITATION_CANCELLED", before,
                toDTO(invitation, null));
    }

    @Transactional
    public void archiveInvitation(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invitation = invitationRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        if (!Boolean.TRUE.equals(invitation.getIsActive())) return;
        if (invitation.getSubmittedAt() != null || invitation.getStatus() == RecordedInterviewStatus.SUBMITTED) {
            throw new ConflictException("Submitted interview invitations cannot be archived.");
        }
        if (invitation.getStatus() != RecordedInterviewStatus.CANCELLED
                && invitation.getStatus() != RecordedInterviewStatus.EXPIRED) {
            throw new ConflictException("Cancel or expire the invitation before archiving it.");
        }

        RecordedInterviewDTO before = toDTO(invitation, null);
        deletePartial(invitation);
        deleteVideo(invitation);
        invitation.setRecordingFileName(null);
        invitation.setRecordingMimeType(null);
        invitation.setRecordingSizeBytes(null);
        invitation.setUploadedChunks(0);
        invitation.setTokenExpiresAt(Instant.now());
        invitation.setIsActive(false);
        RecordedInterviewInvitation archived = invitationRepository.saveAndFlush(invitation);
        auditWriter.write(tenantId, null, actor.getId(), "RECORDED_INVITATION_ARCHIVED", before,
                toDTO(archived, null));
    }

    @Transactional
    public void restoreArchivedInvitation(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invitation = invitationRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        if (Boolean.TRUE.equals(invitation.getIsActive())) return;
        if (invitation.getSubmittedAt() != null || invitation.getStatus() == RecordedInterviewStatus.SUBMITTED) {
            throw new ConflictException("Submitted interview invitations cannot be restored from archive.");
        }

        RecordedInterviewDTO before = toDTO(invitation, null);
        invitation.setIsActive(true);
        RecordedInterviewInvitation restored = invitationRepository.saveAndFlush(invitation);
        auditWriter.write(tenantId, null, actor.getId(), "RECORDED_INVITATION_RESTORED", before,
                toDTO(restored, null));
    }

    private RecordedInterviewInvitation findReviewerInvitation(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invitation = invitationRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        ensureReviewerAccess(invitation, actor);
        if (invitation.getStatus() != RecordedInterviewStatus.SUBMITTED) {
            throw new BadRequestException("The student must submit the recording before it can be reviewed.");
        }
        return invitation;
    }

    @Transactional
    public RecordedInterviewScorecardDTO saveScorecard(
            Long id, RecordedInterviewScorecardRequest request, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invitation = findReviewerInvitation(id, principal);
        RecordedInterviewScorecard scorecard = getOrCreateScorecard(invitation);
        if (scorecard.getPublishedAt() != null || scorecard.getSubmittedAt() != null) {
            throw new ConflictException("The scorecard is locked after submission or publication.");
        }
        if (request.version() == null || !request.version().equals(scorecard.getVersion())) {
            throw new ConflictException("The scorecard changed elsewhere. Reload and try again.");
        }
        RecordedInterviewScorecardDTO before = toScorecardDTO(scorecard);

        List<RubricCriterion> rubric = readRubric(invitation);
        Map<String, RubricCriterion> rubricByName = new HashMap<>();
        rubric.forEach(item -> rubricByName.put(item.name(), item));
        Map<String, ScoreValue> currentScores = new HashMap<>();
        readScores(scorecard).forEach(item -> currentScores.put(item.competencyName(), item));
        Set<String> updatedNames = new HashSet<>();
        if (request.scores() != null) {
            for (RecordedInterviewScorecardRequest.CriterionScoreRequest item : request.scores()) {
                RubricCriterion criterion = rubricByName.get(item.competencyName());
                if (criterion == null || !updatedNames.add(item.competencyName())) {
                    throw new BadRequestException("The scorecard contains an unknown or duplicate competency.");
                }
                if (item.score() != null && (item.score().signum() < 0
                        || item.score().compareTo(BigDecimal.valueOf(criterion.maxScore())) > 0)) {
                    throw new BadRequestException("A competency score must be between zero and its configured maximum.");
                }
                currentScores.put(item.competencyName(), new ScoreValue(
                        criterion.name(), criterion.description(), criterion.weight(), criterion.maxScore(),
                        item.score(), trimToNull(item.feedback())));
            }
        }
        List<ScoreValue> scores = rubric.stream().map(item -> currentScores.getOrDefault(item.name(),
                new ScoreValue(item.name(), item.description(), item.weight(), item.maxScore(), null, null))).toList();
        List<RecordedInterviewScorecardDTO.QuestionScoreDTO> questionScores =
                invitation.getQuestionScoringEnabled() ? updateQuestionScores(invitation, scorecard, request) : List.of();
        if (Boolean.TRUE.equals(invitation.getQuestionScoringEnabled())) {
            scores = questionScores.stream().map(item -> {
                String prompt = questions(invitation).get(item.questionNumber() - 1);
                return new ScoreValue("Question " + item.questionNumber(), prompt, BigDecimal.ONE, 5,
                        item.score(), trimToNull(item.feedback()));
            }).toList();
        }
        scorecard.setReviewer(actor);
        scorecard.setPrivateNotes(trimToNull(request.privateNotes()));
        scorecard.setOverallFeedback(trimToNull(request.overallFeedback()));
        scorecard.setRecommendation(trimToNull(request.recommendation()));
        scorecard.setScoresJson(serializeScores(scores));
        if (Boolean.TRUE.equals(request.submit())) {
            boolean missingScore = Boolean.TRUE.equals(invitation.getQuestionScoringEnabled())
                    ? questionScores.size() != questions(invitation).size()
                    || questionScores.stream().anyMatch(item -> item.score() == null)
                    : scores.stream().anyMatch(item -> item.score() == null);
            if (scorecard.getOverallFeedback() == null || missingScore) {
                throw new BadRequestException("Add overall feedback and score every competency before submitting.");
            }
            scorecard.setSubmittedAt(Instant.now());
        }
        RecordedInterviewScorecard saved = scorecardRepository.saveAndFlush(scorecard);
        RecordedInterviewScorecardDTO after = toScorecardDTO(saved);
        auditWriter.write(tenantId, null, actor.getId(),
                Boolean.TRUE.equals(request.submit()) ? "RECORDED_SCORECARD_SUBMITTED" : "RECORDED_SCORECARD_SAVED",
                before, after);
        return after;
    }

    @Transactional
    public RecordedInterviewScorecardDTO reopenScorecard(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invitation = findReviewerInvitation(id, principal);
        if (!actor.getRoles().stream().flatMap(role -> role.getPermissions().stream())
                .anyMatch(permission -> Boolean.TRUE.equals(permission.getIsActive())
                        && "INTERVIEW_MANAGE".equals(permission.getName()))) {
            throw new AccessDeniedException("Only interview managers can reopen a completed scorecard.");
        }
        RecordedInterviewScorecard scorecard = getOrCreateScorecard(invitation);
        if (scorecard.getSubmittedAt() == null && scorecard.getPublishedAt() == null) {
            return toScorecardDTO(scorecard);
        }
        RecordedInterviewScorecardDTO before = toScorecardDTO(scorecard);
        scorecard.setSubmittedAt(null);
        scorecard.setPublishedAt(null);
        scorecard.setReviewer(actor);
        RecordedInterviewScorecard saved = scorecardRepository.saveAndFlush(scorecard);
        RecordedInterviewScorecardDTO after = toScorecardDTO(saved);
        auditWriter.write(tenantId, null, actor.getId(), "RECORDED_SCORECARD_REOPENED", before, after);
        return after;
    }

    @Transactional
    public RecordedInterviewScorecardDTO publishScorecard(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invitation = findReviewerInvitation(id, principal);
        RecordedInterviewScorecard scorecard = getOrCreateScorecard(invitation);
        if (scorecard.getSubmittedAt() == null) {
            throw new BadRequestException("Submit the scorecard before publishing feedback.");
        }
        if (scorecard.getPublishedAt() == null) {
            RecordedInterviewScorecardDTO before = toScorecardDTO(scorecard);
            scorecard.setPublishedAt(Instant.now());
            RecordedInterviewScorecard saved = scorecardRepository.saveAndFlush(scorecard);
            auditWriter.write(tenantId, null, actor.getId(), "RECORDED_FEEDBACK_PUBLISHED", before,
                    toScorecardDTO(saved));
            if (invitation.getRecipientUser() != null && notificationService != null) {
                notificationService.createOnce(invitation.getRecipientUser().getId(),
                        "recorded.interview.feedback." + invitation.getId(),
                        "Your recorded interview feedback is ready",
                        "Your reviewer has published feedback for " + typeName(invitation) + ".",
                        "/student/mock-interviews/recorded/" + invitation.getId());
            } else if (invitation.getRecipientUser() == null) {
                String feedbackToken = newToken();
                invitation.setFeedbackTokenHash(hash(feedbackToken));
                invitationRepository.saveAndFlush(invitation);
                String feedbackUrl = frontendUrl.replaceAll("/+$", "") + "/mock-interviews/record/" + feedbackToken;
                String body = "<p>Hello " + escapeHtml(invitation.getRecipientName()) + ",</p>"
                        + "<p>Your reviewer has published feedback for <strong>" + escapeHtml(typeName(invitation))
                        + "</strong>.</p><p><a href=\"" + escapeHtml(feedbackUrl)
                        + "\">View your interview feedback</a></p>"
                        + "<p>This private link is available until " + invitation.getTokenExpiresAt() + ".</p>";
                emailOutboxService.enqueue(new EmailOutboxService.EnqueueCommand(
                        tenantId,
                        "recorded-interview-feedback:" + invitation.getId(),
                        "recorded-interview-feedback-" + invitation.getId(),
                        null,
                        invitation.getRecipientEmail(),
                        NotificationCategory.SYSTEM,
                        "RECORDED_INTERVIEW_FEEDBACK",
                        1,
                        "RECORDED_INTERVIEW_FEEDBACK:" + invitation.getId(),
                        "Your recorded mock interview feedback is ready",
                        body,
                        actor.getId(),
                        false));
            }
        }
        return toScorecardDTO(scorecard);
    }

    @Transactional
    public List<RecordedInterviewScorecardDTO> publishScorecards(List<Long> invitationIds, UserPrincipal principal) {
        if (invitationIds == null || invitationIds.isEmpty() || invitationIds.size() > 100
                || invitationIds.stream().distinct().count() != invitationIds.size()) {
            throw new BadRequestException("Select between one and 100 unique scorecards to publish.");
        }
        return invitationIds.stream().map(id -> publishScorecard(id, principal)).toList();
    }

    @Transactional(readOnly = true)
    public RecordedInterviewPublicDTO getPublicInterview(String token) {
        RecordedInterviewInvitation invite = findByToken(token);
        if (!invite.getTokenExpiresAt().isAfter(Instant.now())
                || invite.getStatus() == RecordedInterviewStatus.EXPIRED
                || invite.getStatus() == RecordedInterviewStatus.CANCELLED) {
            throw new ResourceNotFoundException("Interview invitation is unavailable");
        }
        if (invite.getStatus() == RecordedInterviewStatus.SUBMITTED) return publicDTO(invite);
        return publicDTO(invite);
    }

    @Transactional
    public RecordedInterviewPublicDTO consent(String token) {
        return consent(token, false);
    }

    @Transactional
    public RecordedInterviewPublicDTO consent(String token, boolean aiProcessingConsent) {
        RecordedInterviewInvitation invite = findByToken(token);
        resetForConsent(invite);
        if (aiProcessingConsent) {
            invite.setAiProcessingConsentAt(Instant.now());
            invitationRepository.saveAndFlush(invite);
        }
        return publicDTO(invite);
    }

    private void resetForConsent(RecordedInterviewInvitation invite) {
        ensureTokenUsable(invite);
        if (invite.getStartsAt() != null && invite.getStartsAt().isAfter(Instant.now())) {
            throw new ConflictException("This interview invitation is not open yet.");
        }
        if (invite.getStatus() == RecordedInterviewStatus.INVITED
                || invite.getStatus() == RecordedInterviewStatus.RECORDING) {
            if (invite.getStatus() == RecordedInterviewStatus.INVITED) {
                invite.setCameraConsentAt(Instant.now());
                invite.setInterviewStartedAt(Instant.now());
                invite.setStatus(RecordedInterviewStatus.RECORDING);
            }
            invitationRepository.saveAndFlush(invite);
        }
    }

    @Transactional
    public RecordedInterviewAnswerRequest saveAnswer(String token, RecordedInterviewAnswerRequest request) {
        return saveAnswer(findByToken(token), request);
    }

    private RecordedInterviewAnswerRequest saveAnswer(
            RecordedInterviewInvitation invitation, RecordedInterviewAnswerRequest request) {
        ensureTokenUsable(invitation);
        if (invitation.getStatus() != RecordedInterviewStatus.RECORDING
                || invitation.getInterviewStartedAt() == null) {
            throw new ConflictException("Start the interview before saving an answer.");
        }
        if (questionDeadline(invitation).isBefore(Instant.now())) {
            throw new ConflictException("The interview time has ended.");
        }
        int questionCount = questions(invitation).size();
        if (request.questionNumber() < 1 || request.questionNumber() > questionCount) {
            throw new BadRequestException("The selected question does not exist in this interview.");
        }
        String answer = request.answer() == null ? "" : request.answer().trim();
        if (answer.length() > 20000) {
            throw new BadRequestException("An interview answer cannot exceed 20,000 characters.");
        }
        List<RecordedInterviewPublicDTO.AnswerDTO> answers = new java.util.ArrayList<>(readAnswers(invitation));
        RecordedInterviewPublicDTO.AnswerDTO existingAnswer = answers.stream()
                .filter(existing -> existing.questionNumber() == request.questionNumber())
                .findFirst()
                .orElse(null);
        if (existingAnswer != null && existingAnswer.submitted() && !request.submitted()) {
            return new RecordedInterviewAnswerRequest(
                    existingAnswer.questionNumber(), existingAnswer.answer(), true);
        }
        Instant updatedAt = Instant.now();
        RecordedInterviewPublicDTO.AnswerDTO replacement = new RecordedInterviewPublicDTO.AnswerDTO(
                request.questionNumber(),
                answer, request.submitted(), updatedAt);
        answers.removeIf(row -> row.questionNumber() == request.questionNumber());
        answers.add(replacement);
        answers.sort(java.util.Comparator.comparingInt(RecordedInterviewPublicDTO.AnswerDTO::questionNumber));
        invitation.setAnswersJson(serializeJson(answers, "Could not save the interview answer"));
        invitationRepository.saveAndFlush(invitation);
        return new RecordedInterviewAnswerRequest(
                replacement.questionNumber(), replacement.answer(), replacement.submitted());
    }

    @Transactional
    public RecordedInterviewViolationResultDTO recordViolation(
            String token, RecordedInterviewViolationRequest request) {
        return recordViolation(findByToken(token), request);
    }

    private RecordedInterviewViolationResultDTO recordViolation(
            RecordedInterviewInvitation invitation, RecordedInterviewViolationRequest request) {
        ensureTokenUsable(invitation);
        if (invitation.getStatus() != RecordedInterviewStatus.RECORDING) {
            throw new ConflictException("The interview is not in progress.");
        }
        RecordedInterviewViolationDTO event = new RecordedInterviewViolationDTO(
                request.type(), Instant.now(), violationDescription(request.type()));
        List<RecordedInterviewViolationDTO> events = new ArrayList<>(readViolations(invitation));
        events.add(event);
        invitation.setViolationEventsJson(serializeJson(events, "Could not save the interview event log"));
        invitation.setFocusViolationCount(events.size());
        invitationRepository.saveAndFlush(invitation);
        int violationLimit = invitation.getViolationLimit() == null ? MAX_VIOLATIONS : invitation.getViolationLimit();
        boolean shouldTerminate = events.size() >= violationLimit;
        return new RecordedInterviewViolationResultDTO(event, events.size(), shouldTerminate,
                shouldTerminate ? "Interview stopped after reaching the violation limit of " + violationLimit + "." : null);
    }

    @Transactional
    public void appendChunk(String token, int chunkIndex, MultipartFile chunk) {
        appendChunk(findByToken(token), chunkIndex, chunk);
    }

    public RecordedInterviewTranscriptPreviewDTO previewTranscript(String token) {
        RecordedInterviewInvitation invitation = findByToken(token);
        ensureTokenUsable(invitation);
        return previewTranscript(invitation);
    }

    private RecordedInterviewTranscriptPreviewDTO previewTranscript(RecordedInterviewInvitation invitation) {
        if (invitation.getStatus() != RecordedInterviewStatus.RECORDING) {
            throw new ConflictException("Transcript preview is available only before submitting the interview.");
        }
        if (invitation.getAiProcessingConsentAt() == null) {
            throw new BadRequestException("The student has not consented to AI transcription.");
        }
        if (invitation.getRecordingFileName() == null
                || invitation.getUploadedChunks() == null
                || invitation.getUploadedChunks() == 0) {
            throw new BadRequestException("Record and upload a video before previewing its transcript.");
        }
        Path partialRecording = recordingPath(invitation.getRecordingFileName() + ".part");
        if (!Files.isRegularFile(partialRecording)) {
            throw new BadRequestException("The uploaded interview video is not available for transcription.");
        }
        return aiService.transcribe(partialRecording, questions(invitation));
    }

    private void appendChunk(RecordedInterviewInvitation invite, int chunkIndex, MultipartFile chunk) {
        if (chunk == null || chunk.isEmpty() || chunk.getSize() > MAX_CHUNK_BYTES) {
            throw new BadRequestException("Video chunk must be between 1 byte and 8 MB");
        }
        ensureTokenUsable(invite);
        if (invite.getStatus() != RecordedInterviewStatus.RECORDING || invite.getCameraConsentAt() == null) {
            throw new BadRequestException("Confirm camera consent before recording.");
        }
        if (chunkIndex < 0 || chunkIndex > 10000) throw new BadRequestException("Invalid video chunk index");
        String contentType = chunk.getContentType() == null ? "" : chunk.getContentType().toLowerCase(Locale.ROOT);
        if (!contentType.startsWith("video/webm")) throw new BadRequestException("Only WebM video is supported");
        if (chunkIndex == 0) {
            try (var signatureStream = chunk.getInputStream()) {
                byte[] signature = signatureStream.readNBytes(4);
                if (signature.length != 4 || signature[0] != 0x1a || signature[1] != 0x45
                        || signature[2] != (byte) 0xdf || signature[3] != (byte) 0xa3) {
                    throw new BadRequestException("Uploaded file is not a valid WebM recording.");
                }
            } catch (IOException e) {
                throw new BadRequestException("Could not inspect the uploaded video.");
            }
        }

        synchronized (UPLOAD_LOCKS.computeIfAbsent(invite.getId(), ignored -> new Object())) {
            if (chunkIndex < invite.getUploadedChunks()) return;
            if (chunkIndex != invite.getUploadedChunks()) throw new BadRequestException("Video chunks must be uploaded in order");
            long newSize = (invite.getRecordingSizeBytes() == null ? 0 : invite.getRecordingSizeBytes()) + chunk.getSize();
            if (newSize > MAX_VIDEO_BYTES) throw new BadRequestException("Recording size is limited to 250 MB");
            String fileName = invite.getRecordingFileName();
            if (fileName == null) {
                fileName = UUID.randomUUID() + ".webm";
                invite.setRecordingFileName(fileName);
                invite.setRecordingMimeType("video/webm");
            }
            Path part = recordingPath(fileName + ".part");
            try {
                Files.createDirectories(part.getParent());
                try (FileChannel channel = FileChannel.open(part,
                        StandardOpenOption.CREATE, StandardOpenOption.WRITE, StandardOpenOption.APPEND);
                     var input = chunk.getInputStream()) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        var bytes = java.nio.ByteBuffer.wrap(buffer, 0, read);
                        while (bytes.hasRemaining()) channel.write(bytes);
                    }
                    channel.force(false);
                }
                invite.setRecordingSizeBytes(newSize);
                invite.setUploadedChunks(invite.getUploadedChunks() + 1);
                invitationRepository.saveAndFlush(invite);
            } catch (IOException e) {
                throw new IllegalStateException("Could not store interview video chunk", e);
            }
        }
    }

    @Transactional
    public RecordedInterviewPublicDTO submit(String token) {
        return submitInvitation(findByToken(token), 0, false);
    }

    @Transactional
    public RecordedInterviewPublicDTO submit(String token, int focusViolationCount) {
        return submitInvitation(findByToken(token), focusViolationCount, false);
    }

    @Transactional
    public RecordedInterviewPublicDTO submit(String token, int focusViolationCount, boolean terminatedForViolation) {
        return submitInvitation(findByToken(token), focusViolationCount, terminatedForViolation);
    }

    private RecordedInterviewPublicDTO submitInvitation(
            RecordedInterviewInvitation invite, int focusViolationCount, boolean terminatedForViolation) {
        if (invite.getStatus() == RecordedInterviewStatus.SUBMITTED) return publicDTO(invite);
        ensureTokenUsable(invite);
        if (invite.getStatus() != RecordedInterviewStatus.RECORDING || invite.getUploadedChunks() == 0) {
            throw new BadRequestException("Record and upload a video before submitting.");
        }
        Path part = recordingPath(invite.getRecordingFileName() + ".part");
        Path complete = recordingPath(invite.getRecordingFileName());
        try {
            if (!Files.isRegularFile(part) || Files.size(part) == 0) {
                throw new BadRequestException("The recorded video is missing.");
            }
            Files.move(part, complete, StandardCopyOption.ATOMIC_MOVE);
        } catch (IOException e) {
            throw new IllegalStateException("Could not finalize interview video", e);
        }
        invite.setStatus(RecordedInterviewStatus.SUBMITTED);
        invite.setSubmittedAt(Instant.now());
        int violations = Math.max(readViolations(invite).size(), Math.max(0, Math.min(1000, focusViolationCount)));
        invite.setFocusViolationCount(violations);
        int violationLimit = invite.getViolationLimit() == null ? MAX_VIOLATIONS : invite.getViolationLimit();
        if (terminatedForViolation || violations >= violationLimit) {
            invite.setFailureReason("Interview automatically stopped after " + violations
                    + " recorded rule violations (limit: " + violationLimit + ").");
        }
        invite.setAiAnalysisStatus(invite.getAiProcessingConsentAt() == null
                ? RecordedInterviewAnalysisStatus.NOT_CONSENTED
                : RecordedInterviewAnalysisStatus.QUEUED);
        invite.setAiAnalysisAttempts(0);
        invite.setAiAnalysisNextAttemptAt(null);
        invite.setAiAnalysisLeaseExpiresAt(null);
        invite.setAiAnalysisError(null);
        invite.setVideoExpiresAt(Instant.now().plus(30, ChronoUnit.DAYS));
        invite.setTokenExpiresAt(invite.getVideoExpiresAt());
        invitationRepository.saveAndFlush(invite);
        return publicDTO(invite);
    }

    @Transactional(readOnly = true)
    public Resource video(Long id, UserPrincipal principal) {
        RecordedInterviewInvitation invite = findReviewerInvitation(id, principal);
        if (invite.getStatus() != RecordedInterviewStatus.SUBMITTED
                || invite.getVideoExpiresAt() == null || !invite.getVideoExpiresAt().isAfter(Instant.now())) {
            throw new ResourceNotFoundException("Recorded video not found");
        }
        Path path = recordingPath(invite.getRecordingFileName());
        if (!Files.isRegularFile(path)) throw new ResourceNotFoundException("Recorded video not found");
        return new FileSystemResource(path);
    }

    @Transactional
    public void deleteSubmittedVideo(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        requireAdmin(actor);
        Long tenantId = requireActiveTenant(actor);
        RecordedInterviewInvitation invitation = invitationRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
        if (invitation.getStatus() != RecordedInterviewStatus.SUBMITTED) {
            throw new ConflictException("Only submitted interview videos can be deleted.");
        }
        if (isAnalysisInProgress(invitation.getAiAnalysisStatus())) {
            throw new ConflictException("Wait for the consented AI analysis to finish before deleting this video.");
        }
        if (invitation.getRecordingFileName() == null) return;

        RecordedInterviewDTO before = toDTO(invitation, null);
        deletePartial(invitation);
        deleteVideo(invitation);
        invitation.setRecordingFileName(null);
        invitation.setRecordingMimeType(null);
        invitation.setRecordingSizeBytes(null);
        invitation.setUploadedChunks(0);
        invitation.setVideoExpiresAt(null);
        RecordedInterviewInvitation saved = invitationRepository.saveAndFlush(invitation);
        auditWriter.write(tenantId, null, actor.getId(), "RECORDED_VIDEO_DELETED", before,
                toDTO(saved, null));
    }

    @Transactional
    public int expireInvitationsAndDeleteVideos() {
        Instant now = Instant.now();
        int processed = 0;
        for (RecordedInterviewInvitation invite : invitationRepository.findAllByStatusAndTokenExpiresAtBefore(
                RecordedInterviewStatus.INVITED, now)) {
            invite.setStatus(RecordedInterviewStatus.EXPIRED);
            invitationRepository.save(invite);
            processed++;
        }
        for (RecordedInterviewInvitation invite : invitationRepository.findAllByStatusAndTokenExpiresAtBefore(
                RecordedInterviewStatus.RECORDING, now)) {
            deletePartial(invite);
            invite.setStatus(RecordedInterviewStatus.EXPIRED);
            invitationRepository.save(invite);
            processed++;
        }
        for (RecordedInterviewInvitation invite : invitationRepository.findAllByStatusAndVideoExpiresAtBefore(
                RecordedInterviewStatus.SUBMITTED, now)) {
            RecordedInterviewDTO before = toDTO(invite, null);
            if (isAnalysisInProgress(invite.getAiAnalysisStatus())) {
                invite.setAiAnalysisStatus(RecordedInterviewAnalysisStatus.FAILED);
                invite.setAiAnalysisError(
                        "AI analysis could not finish before the recording retention deadline.");
                invite.setAiAnalysisNextAttemptAt(null);
                invite.setAiAnalysisLeaseExpiresAt(null);
            }
            deletePartial(invite);
            deleteVideo(invite);
            invite.setRecordingFileName(null);
            invite.setRecordingMimeType(null);
            invite.setRecordingSizeBytes(null);
            invite.setUploadedChunks(0);
            invite.setVideoExpiresAt(null);
            RecordedInterviewInvitation saved = invitationRepository.saveAndFlush(invite);
            auditWriter.write(invite.getTenantId(), null, null, "RECORDED_VIDEO_AUTO_DELETED", before,
                    toDTO(saved, null));
            processed++;
        }
        return processed;
    }

    private User resolveRecipient(
            RecordedInterviewInvitationCreateRequest.Recipient recipient,
            Long tenantId) {
        if ((recipient.userId() == null) == (recipient.email() == null || recipient.email().isBlank())) {
            throw new BadRequestException("Provide either an internal user ID or an email address for each recipient.");
        }
        if (recipient.userId() != null) {
            return userRepository.findByIdAndIsActiveTrue(recipient.userId())
                    .filter(user -> tenantId.equals(user.getTenantId()))
                    .filter(user -> !Boolean.TRUE.equals(user.getLocked()))
                    .filter(user -> user.getRoles().stream()
                            .anyMatch(role -> "STUDENT".equalsIgnoreCase(role.getName())))
                    .orElseThrow(() -> new ResourceNotFoundException("Active recipient not found in this tenant"));
        }
        String email = recipient.email().trim();
        if (!email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) throw new BadRequestException("Invalid recipient email");
        return null;
    }

    private User resolveReviewer(Long reviewerUserId, Long tenantId) {
        if (reviewerUserId == null) return null;
        return userRepository.findByIdAndIsActiveTrue(reviewerUserId)
                .filter(user -> tenantId.equals(user.getTenantId()))
                .filter(user -> !Boolean.TRUE.equals(user.getLocked()))
                .filter(this::canReviewRecordedInterviews)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "The selected reviewer is inactive or does not have interview review permission."));
    }

    private boolean canReviewRecordedInterviews(User user) {
        return user.getRoles().stream()
                .filter(role -> Boolean.TRUE.equals(role.getIsActive()))
                .flatMap(role -> role.getPermissions().stream())
                .anyMatch(permission -> Boolean.TRUE.equals(permission.getIsActive())
                        && ("INTERVIEW_SCORE".equals(permission.getName())
                        || "INTERVIEW_MANAGE".equals(permission.getName())));
    }

    private void ensureReviewerAccess(RecordedInterviewInvitation invitation, User actor) {
        Long actorId = actor.getId();
        boolean createdByActor = invitation.getInvitedBy() != null
                && actorId.equals(invitation.getInvitedBy().getId());
        boolean assignedToActor = invitation.getAssignedReviewer() != null
                && actorId.equals(invitation.getAssignedReviewer().getId());
        if (!createdByActor && !assignedToActor) {
            throw new AccessDeniedException(
                    "Only the invitation creator or its assigned reviewer can access interview review data.");
        }
    }

    private boolean isAnalysisInProgress(RecordedInterviewAnalysisStatus status) {
        return status == RecordedInterviewAnalysisStatus.QUEUED
                || status == RecordedInterviewAnalysisStatus.PROCESSING
                || status == RecordedInterviewAnalysisStatus.RETRY_WAIT;
    }

    private String aiFailureMessage(RuntimeException failure) {
        String message = failure instanceof BadRequestException && failure.getMessage() != null
                ? failure.getMessage()
                : "AI analysis failed. A retry will be attempted.";
        return message.length() <= 500 ? message : message.substring(0, 500);
    }

    private boolean isInterviewQuestion(Question question) {
        return Boolean.TRUE.equals(question.getIsActive())
                && question.getSourceQuestionId() == null
                && question.getExamId() == null
                && !"AI_GENERATED".equalsIgnoreCase(question.getSource())
                && !Boolean.TRUE.equals(question.getIsAiGenerated());
    }

    private String interviewPrompt(Question question) {
        String prompt = question.getContent().trim();
        if (question.getType() != QuestionType.MULTIPLE_CHOICE || question.getOptions().isEmpty()) {
            return prompt;
        }

        List<String> options = question.getOptions().stream()
                .map(option -> option.getContent().trim())
                .filter(option -> !option.isEmpty())
                .toList();
        if (options.isEmpty()) return prompt;

        StringBuilder questionWithOptions = new StringBuilder(prompt).append("\n\nAnswer choices:");
        for (int index = 0; index < options.size(); index++) {
            questionWithOptions.append('\n').append(index + 1).append(". ").append(options.get(index));
        }
        return questionWithOptions.toString();
    }

    private InterviewType createInvitationBackingType(String title, List<String> prompts, Long tenantId) {
        InterviewType type = new InterviewType();
        type.setTenantId(tenantId);
        type.setName(createUniqueBackingTypeName(title));
        type.setDescription("System-generated format for a recorded interview invitation.");
        type.setDurationMinutes(15);
        type.setIsActive(false);
        for (int index = 0; index < prompts.size(); index++) {
            InterviewCompetency competency = new InterviewCompetency();
            competency.setName("Question " + (index + 1));
            competency.setDescription(prompts.get(index));
            competency.setWeight(BigDecimal.ONE);
            competency.setMaxScore(5);
            competency.setDisplayOrder(index);
            type.addCompetency(competency);

            InterviewQuestion question = new InterviewQuestion();
            question.setPrompt(prompts.get(index));
            question.setCompetency(competency);
            question.setDisplayOrder(index);
            type.addQuestion(question);
        }
        return interviewTypeRepository.saveAndFlush(type);
    }

    private String createUniqueBackingTypeName(String title) {
        String suffix = " [recorded-" + UUID.randomUUID().toString().substring(0, 8) + "]";
        int maxTitleLength = 120 - suffix.length();
        String normalized = title.trim();
        if (normalized.length() > maxTitleLength) normalized = normalized.substring(0, maxTitleLength);
        return normalized + suffix;
    }

    private RecordedInterviewInvitation findByToken(String token) {
        if (token == null || token.length() < 32 || token.length() > 100) {
            throw new ResourceNotFoundException("Interview invitation not found");
        }
        String tokenHash = hash(token);
        RecordedInterviewInvitation invitation = invitationRepository.findByTokenHashOrFeedbackTokenHash(
                tokenHash, tokenHash).orElseThrow(
                () -> new ResourceNotFoundException("Interview invitation not found"));
        if (!Boolean.TRUE.equals(invitation.getIsActive())) {
            throw new ResourceNotFoundException("Interview invitation is unavailable");
        }
        return invitation;
    }

    private RecordedInterviewInvitation findOwnedInvitation(Long id, UserPrincipal principal) {
        User actor = requireActor(principal);
        Long tenantId = requireActiveTenant(actor);
        return invitationRepository.findByIdAndTenantIdAndRecipientUser_IdAndIsActiveTrue(
                        id, tenantId, actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Recorded interview not found"));
    }

    private void ensureTokenUsable(RecordedInterviewInvitation invite) {
        if (!invite.getTokenExpiresAt().isAfter(Instant.now())
                || invite.getStatus() == RecordedInterviewStatus.EXPIRED
                || invite.getStatus() == RecordedInterviewStatus.CANCELLED
                || invite.getStatus() == RecordedInterviewStatus.SUBMITTED) {
            throw new ResourceNotFoundException("Interview invitation is unavailable");
        }
    }

    private Instant questionDeadline(RecordedInterviewInvitation invitation) {
        if (invitation.getInterviewStartedAt() == null) return null;
        int duration = invitation.getDurationMinutes() == null ? 45 : invitation.getDurationMinutes();
        return invitation.getInterviewStartedAt().plus(duration, ChronoUnit.MINUTES);
    }

    private String violationDescription(String type) {
        return switch (type) {
            case "TAB_SWITCH" -> "Student left the interview tab.";
            case "CAMERA_DISABLED" -> "Student disabled the camera.";
            case "CAMERA_UNAVAILABLE" -> "Camera became unavailable.";
            case "FULLSCREEN_EXIT" -> "Student left full-screen mode.";
            default -> "Interview rule violation.";
        };
    }

    private List<RecordedInterviewPublicDTO.AnswerDTO> readAnswers(RecordedInterviewInvitation invitation) {
        if (invitation.getAnswersJson() == null || invitation.getAnswersJson().isBlank()) return List.of();
        try {
            return objectMapper.readValue(invitation.getAnswersJson(), new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read the recorded interview answers", e);
        }
    }

    private List<RecordedInterviewViolationDTO> readViolations(RecordedInterviewInvitation invitation) {
        if (invitation.getViolationEventsJson() == null || invitation.getViolationEventsJson().isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(invitation.getViolationEventsJson(), new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read the recorded interview event log", e);
        }
    }

    private String serializeJson(Object value, String errorMessage) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(errorMessage, e);
        }
    }

    private RecordedInterviewPublicDTO publicDTO(RecordedInterviewInvitation invite) {
        RecordedInterviewScorecard scorecard = scorecardRepository.findByInvitation_Id(invite.getId()).orElse(null);
        boolean published = scorecard != null && scorecard.getPublishedAt() != null;
        List<RecordedInterviewPublicDTO.PublishedScoreDTO> publishedScores = published
                ? readScores(scorecard).stream().map(item -> new RecordedInterviewPublicDTO.PublishedScoreDTO(
                        item.competencyName(), item.score(), item.weight(), item.maxScore(), item.feedback())).toList()
                : List.of();
        boolean videoAvailable = invite.getStatus() == RecordedInterviewStatus.SUBMITTED
                && invite.getRecordingFileName() != null
                && invite.getVideoExpiresAt() != null
                && invite.getVideoExpiresAt().isAfter(Instant.now())
                && Files.isRegularFile(recordingPath(invite.getRecordingFileName()));
        RecordedInterviewScorecardDTO scorecardDTO = published ? toScorecardDTO(scorecard) : null;
        return new RecordedInterviewPublicDTO(invite.getRecipientName(), typeName(invite), questions(invite),
                invite.getStatus().name(), videoAvailable, invite.getAiProcessingConsentAt() != null,
                published ? scorecard.getPublishedAt() : null,
                published ? scorecard.getOverallFeedback() : null,
                published ? scorecard.getRecommendation() : null, publishedScores,
                published && scorecardDTO != null ? scorecardDTO.overallPercent() : null,
                invite.getStartsAt(), invite.getTokenExpiresAt(),
                invite.getDurationMinutes() == null ? 45 : invite.getDurationMinutes(),
                invite.getViolationLimit() == null ? MAX_VIOLATIONS : invite.getViolationLimit(),
                Boolean.TRUE.equals(invite.getQuestionScoringEnabled()), invite.getInterviewStartedAt(),
                questionDeadline(invite), invite.getUploadedChunks() == null ? 0 : invite.getUploadedChunks(),
                invite.getFocusViolationCount() == null ? 0 : invite.getFocusViolationCount(),
                readViolations(invite), readAnswers(invite),
                published && scorecardDTO != null
                        ? scorecardDTO.questionScores().stream()
                                .map(item -> new RecordedInterviewPublicDTO.PublishedQuestionScoreDTO(
                                        item.questionNumber(), item.score(), item.feedback()))
                                .toList()
                        : List.of(),
                invite.getFailureReason());
    }

    private RecordedInterviewDTO toDTO(RecordedInterviewInvitation invite, String emailStatus) {
        return toDTO(invite, emailStatus, scorecardRepository.findByInvitation_Id(invite.getId()).orElse(null), null);
    }

    private RecordedInterviewDTO toDTO(
            RecordedInterviewInvitation invite, String emailStatus, Long viewerId) {
        return toDTO(invite, emailStatus, scorecardRepository.findByInvitation_Id(invite.getId()).orElse(null), viewerId);
    }

    private List<RecordedInterviewDTO> toDTOs(
            List<RecordedInterviewInvitation> invitations, String emailStatus, Long viewerId) {
        if (invitations.isEmpty()) return List.of();
        List<Long> ids = invitations.stream().map(RecordedInterviewInvitation::getId).toList();
        Map<Long, RecordedInterviewScorecard> scorecards = scorecardRepository.findAllByInvitation_IdIn(ids).stream()
                .collect(java.util.stream.Collectors.toMap(row -> row.getInvitation().getId(), row -> row));
        return invitations.stream()
                .map(invite -> toDTO(invite, emailStatus, scorecards.get(invite.getId()), viewerId))
                .toList();
    }

    private RecordedInterviewDTO toDTO(
            RecordedInterviewInvitation invite,
            String emailStatus,
            RecordedInterviewScorecard scorecard,
            Long viewerId) {
        boolean videoAvailable = invite.getStatus() == RecordedInterviewStatus.SUBMITTED
                && invite.getRecordingFileName() != null
                && invite.getVideoExpiresAt() != null && invite.getVideoExpiresAt().isAfter(Instant.now());
        RecordedInterviewAnalysisStatus analysisStatus = invite.getAiAnalysisStatus();
        if (analysisStatus == null) analysisStatus = RecordedInterviewAnalysisStatus.NOT_REQUESTED;
        if (invite.getStatus() == RecordedInterviewStatus.SUBMITTED
                && analysisStatus == RecordedInterviewAnalysisStatus.NOT_REQUESTED
                && invite.getAiProcessingConsentAt() == null) {
            analysisStatus = RecordedInterviewAnalysisStatus.NOT_CONSENTED;
        }
        return new RecordedInterviewDTO(invite.getId(), invite.getRecipientName(), invite.getRecipientEmail(),
                typeName(invite), questions(invite), invite.getStatus(), invite.getCreatedAt(), invite.getStartsAt(),
                invite.getTokenExpiresAt(), invite.getDurationMinutes() == null ? 45 : invite.getDurationMinutes(),
                invite.getViolationLimit() == null ? MAX_VIOLATIONS : invite.getViolationLimit(),
                Boolean.TRUE.equals(invite.getQuestionScoringEnabled()), invite.getInterviewStartedAt(), invite.getSubmittedAt(),
                scorecard == null ? null : scorecard.getSubmittedAt(),
                invite.getVideoExpiresAt(), videoAvailable, invite.getTranscriptSnapshot() != null,
                invite.getFocusViolationCount() == null ? 0 : invite.getFocusViolationCount(),
                invite.getFailureReason(), readViolations(invite), readAnswers(invite),
                scorecard != null && scorecard.getSubmittedAt() != null,
                scorecard != null && scorecard.getPublishedAt() != null,
                !Boolean.TRUE.equals(invite.getIsActive()), emailStatus,
                canReviewInvitation(invite, viewerId),
                invite.getAssignedReviewer() == null ? null : invite.getAssignedReviewer().getFullName(),
                analysisStatus,
                invite.getAiAnalysisAttempts() == null ? 0 : invite.getAiAnalysisAttempts(),
                invite.getAiAnalysisError());
    }

    private boolean canReviewInvitation(RecordedInterviewInvitation invitation, Long viewerId) {
        return viewerId != null
                && ((invitation.getInvitedBy() != null && viewerId.equals(invitation.getInvitedBy().getId()))
                || (invitation.getAssignedReviewer() != null
                && viewerId.equals(invitation.getAssignedReviewer().getId())));
    }

    private RecordedInterviewScorecard getOrCreateScorecard(RecordedInterviewInvitation invitation) {
        RecordedInterviewScorecard existing = scorecardRepository.findByInvitation_Id(invitation.getId()).orElse(null);
        if (invitation.getRubricSnapshot() == null) {
            invitation.setRubricSnapshot(serializeRubric(invitation.getInterviewType()));
            invitationRepository.saveAndFlush(invitation);
        }
        if (existing != null) return existing;
        RecordedInterviewScorecard scorecard = new RecordedInterviewScorecard();
        scorecard.setInvitation(invitation);
        scorecard.setScoresJson(serializeScores(initialScoreValues(invitation.getInterviewType())));
        if (Boolean.TRUE.equals(invitation.getQuestionScoringEnabled())) {
            scorecard.setQuestionScoresJson(serializeJson(initialQuestionScores(invitation),
                    "Could not initialize question scores"));
        }
        return scorecardRepository.saveAndFlush(scorecard);
    }

    private List<RecordedInterviewScorecardDTO.QuestionScoreDTO> updateQuestionScores(
            RecordedInterviewInvitation invitation,
            RecordedInterviewScorecard scorecard,
            RecordedInterviewScorecardRequest request) {
        List<RecordedInterviewScorecardDTO.QuestionScoreDTO> current =
                readQuestionScores(scorecard.getQuestionScoresJson(), invitation);
        if (request.questionScores() == null) return current;
        Map<Integer, RecordedInterviewScorecardDTO.QuestionScoreDTO> updated = new HashMap<>();
        current.forEach(item -> updated.put(item.questionNumber(), item));
        Set<Integer> seen = new HashSet<>();
        for (RecordedInterviewScorecardRequest.QuestionScoreRequest item : request.questionScores()) {
            if (item.questionNumber() == null || item.questionNumber() < 1
                    || item.questionNumber() > current.size() || !seen.add(item.questionNumber())) {
                throw new BadRequestException("The scorecard contains an unknown or duplicate question.");
            }
            if (item.score() != null && (item.score().signum() < 0
                    || item.score().compareTo(BigDecimal.valueOf(5)) > 0)) {
                throw new BadRequestException("Each question score must be between zero and five.");
            }
            updated.put(item.questionNumber(), new RecordedInterviewScorecardDTO.QuestionScoreDTO(
                    item.questionNumber(), item.score(), trimToNull(item.feedback())));
        }
        List<RecordedInterviewScorecardDTO.QuestionScoreDTO> result = current.stream()
                .map(item -> updated.get(item.questionNumber())).toList();
        scorecard.setQuestionScoresJson(serializeJson(result, "Could not save question scores"));
        return result;
    }

    private List<RecordedInterviewScorecardDTO.QuestionScoreDTO> initialQuestionScores(
            RecordedInterviewInvitation invitation) {
        List<String> interviewQuestions = questions(invitation);
        List<RecordedInterviewScorecardDTO.QuestionScoreDTO> scores = new ArrayList<>();
        for (int index = 0; index < interviewQuestions.size(); index++) {
            scores.add(new RecordedInterviewScorecardDTO.QuestionScoreDTO(index + 1, null, null));
        }
        return scores;
    }

    private List<RecordedInterviewScorecardDTO.QuestionScoreDTO> readQuestionScores(
            String json, RecordedInterviewInvitation invitation) {
        if (json == null || json.isBlank()) return initialQuestionScores(invitation);
        try {
            return objectMapper.readValue(json, new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read the recorded interview question scores", e);
        }
    }

    private boolean hasPublishedFeedback(RecordedInterviewInvitation invitation) {
        return scorecardRepository.findByInvitation_Id(invitation.getId())
                .map(scorecard -> scorecard.getPublishedAt() != null)
                .orElse(false);
    }

    private RecordedInterviewScorecardDTO toScorecardDTO(RecordedInterviewScorecard scorecard) {
        List<RecordedInterviewScorecardDTO.CriterionScoreDTO> scores = readScores(scorecard).stream()
                .map(item -> new RecordedInterviewScorecardDTO.CriterionScoreDTO(item.competencyName(),
                        item.competencyDescription(), item.score(), item.weight(), item.maxScore(), item.feedback()))
                .toList();
        List<RecordedInterviewScorecardDTO.QuestionScoreDTO> questionScores =
                Boolean.TRUE.equals(scorecard.getInvitation().getQuestionScoringEnabled())
                        ? readQuestionScores(scorecard.getQuestionScoresJson(), scorecard.getInvitation())
                        : List.of();
        BigDecimal scoredPoints = questionScores.stream().map(RecordedInterviewScorecardDTO.QuestionScoreDTO::score)
                .filter(java.util.Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
        long scoredCount = questionScores.stream()
                .filter(item -> item.score() != null).count();
        BigDecimal overallPercent = scoredCount == 0 ? null
                : scoredPoints.multiply(BigDecimal.valueOf(20)).divide(
                        BigDecimal.valueOf(scoredCount), 1, java.math.RoundingMode.HALF_UP);
        return new RecordedInterviewScorecardDTO(scorecard.getInvitation().getId(), scorecard.getVersion(),
                scorecard.getPrivateNotes(), scorecard.getOverallFeedback(), scorecard.getRecommendation(),
                scorecard.getSubmittedAt(), scorecard.getPublishedAt(), scores, questionScores, overallPercent);
    }

    private List<RubricCriterion> initialScores(InterviewType type) {
        return type.getCompetencies().stream().map(item -> new RubricCriterion(item.getName(),
                item.getDescription(), item.getWeight(), item.getMaxScore(), item.getDisplayOrder())).toList();
    }

    private List<ScoreValue> initialScoreValues(InterviewType type) {
        return initialScores(type).stream().map(item -> new ScoreValue(item.name(), item.description(),
                item.weight(), item.maxScore(), null, null)).toList();
    }

    private String serializeRubric(InterviewType type) {
        try {
            return objectMapper.writeValueAsString(initialScores(type));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not snapshot the interview rubric", e);
        }
    }

    private String serializeScores(List<ScoreValue> scores) {
        try {
            return objectMapper.writeValueAsString(scores);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not save the recorded interview scorecard", e);
        }
    }

    private List<RubricCriterion> readRubric(RecordedInterviewInvitation invitation) {
        if (invitation.getRubricSnapshot() == null) return List.of();
        try {
            return objectMapper.readValue(invitation.getRubricSnapshot(), new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read the recorded interview rubric", e);
        }
    }

    private List<ScoreValue> readScores(RecordedInterviewScorecard scorecard) {
        if (scorecard.getScoresJson() == null) return List.of();
        try {
            return objectMapper.readValue(scorecard.getScoresJson(), new TypeReference<>() { });
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read the recorded interview scorecard", e);
        }
    }

    private record RubricCriterion(String name, String description, BigDecimal weight,
                                   Integer maxScore, Integer displayOrder) { }

    private record ScoreValue(String competencyName, String competencyDescription, BigDecimal weight,
                              Integer maxScore, BigDecimal score, String feedback) { }

    private User requireActor(UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || principal.getUser().getId() == null) {
            throw new AccessDeniedException("Authenticated user is required.");
        }
        return userRepository.findByIdAndIsActiveTrue(principal.getUser().getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private Long requireActiveTenant(User actor) {
        Long tenantId = actor.getTenantId();
        Tenant tenant = tenantRepository.findById(tenantId)
                .orElseThrow(() -> new AccessDeniedException("Tenant scope is unavailable."));
        if (!Boolean.TRUE.equals(tenant.getActive()) || !Boolean.TRUE.equals(tenant.getIsActive())) {
            throw new AccessDeniedException("The tenant is not active.");
        }
        return tenantId;
    }

    private void requireAdmin(User user) {
        boolean admin = user.getRoles().stream()
                .filter(role -> Boolean.TRUE.equals(role.getIsActive()))
                .anyMatch(role -> "ADMIN".equalsIgnoreCase(role.getName()));
        if (!admin) {
            throw new AccessDeniedException("Only an Admin can delete a recorded interview video.");
        }
    }

    private Path recordingPath(String name) {
        if (name == null || !name.matches("[a-f0-9-]{36}\\.webm(?:\\.part)?")) {
            throw new ResourceNotFoundException("Recorded video not found");
        }
        return Path.of(storagePath).toAbsolutePath().normalize().resolve(name);
    }

    private void deletePartial(RecordedInterviewInvitation invite) {
        if (invite.getRecordingFileName() == null) return;
        try { Files.deleteIfExists(recordingPath(invite.getRecordingFileName() + ".part")); }
        catch (IOException e) { throw new IllegalStateException("Could not remove expired video upload", e); }
    }

    private void deleteVideo(RecordedInterviewInvitation invite) {
        if (invite.getRecordingFileName() == null) return;
        try { Files.deleteIfExists(recordingPath(invite.getRecordingFileName())); }
        catch (IOException e) { throw new IllegalStateException("Could not remove expired interview video", e); }
    }

    private String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch (Exception e) { throw new IllegalStateException("SHA-256 is unavailable", e); }
    }

    private String escapeHtml(String value) {
        return org.springframework.web.util.HtmlUtils.htmlEscape(value == null ? "" : value);
    }

    private String serializeQuestions(InterviewType type) {
        try {
            return objectMapper.writeValueAsString(type.getQuestions().stream()
                    .map(question -> question.getPrompt()).toList());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not snapshot interview questions", e);
        }
    }

    private List<String> questions(RecordedInterviewInvitation invite) {
        try {
            return objectMapper.readValue(invite.getQuestionsSnapshot(), new TypeReference<List<String>>() { });
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored interview questions are invalid", e);
        }
    }

    private String typeName(RecordedInterviewInvitation invite) {
        return invite.getInterviewTypeNameSnapshot() == null
                ? invite.getInterviewType().getName() : invite.getInterviewTypeNameSnapshot();
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
