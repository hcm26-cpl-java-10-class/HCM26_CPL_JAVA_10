package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.dto.*;
import com.example.starter_project_2025.system.question.core.domain.Question;
import com.example.starter_project_2025.system.question.core.domain.QuestionRepository;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import com.example.starter_project_2025.system.rbac.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class InterviewSessionService {

    private static final String ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final int ROOM_CODE_LENGTH = 8;
    private static final Set<String> SUPPORTED_CUSTOM_TYPES = Set.of("ORAL", "ESSAY", "CODING");
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final InterviewSessionRepository sessionRepository;
    private final InterviewSessionQuestionRepository questionRepository;
    private final InterviewInvitationRepository invitationRepository;
    private final InterviewParticipantRepository participantRepository;
    private final QuestionRepository bankQuestionRepository;
    private final ExamAccessGuard examAccessGuard;

    @Transactional
    public InterviewSessionDTO createSession(CreateInterviewSessionRequest request, UserPrincipal principal) {
        User owner = requireManager(principal);

        if (request.scheduledStart() != null
                && request.scheduledEnd() != null
                && !request.scheduledEnd().isAfter(request.scheduledStart())) {
            throw new BadRequestException("Scheduled end time must be after scheduled start time");
        }

        InterviewSessionStatus status = resolveInitialStatus(request);

        InterviewSession session = new InterviewSession();
        session.setTitle(request.title().trim());
        session.setDescription(trimToNull(request.description()));
        session.setOwner(owner);
        session.setRoomCode(generateUniqueRoomCode());
        session.setScheduledStart(request.scheduledStart());
        session.setScheduledEnd(request.scheduledEnd());
        session.setDurationMinutes(request.durationMinutes());
        session.setStatus(status);
        session.setRoomMode(request.roomMode() != null ? request.roomMode() : InterviewRoomMode.ONE_TO_ONE);
        session.setAllowQuestionNavigation(Boolean.TRUE.equals(request.allowQuestionNavigation()));

        session = sessionRepository.save(session);

        List<InterviewSessionQuestion> savedQuestions = saveInitialQuestions(session, request.initialQuestions());
        return toDetailDto(session, savedQuestions, true);
    }

    @Transactional(readOnly = true)
    public List<InterviewSessionSummaryDTO> listTeachingSessions(UserPrincipal principal) {
        User user = requireManager(principal);
        List<InterviewSession> sessions = examAccessGuard.isAdmin(principal)
                ? sessionRepository.findAllByIsActiveTrueOrderByCreatedAtDesc()
                : sessionRepository.findAllByOwner_IdAndIsActiveTrueOrderByCreatedAtDesc(user.getId());

        return sessions.stream()
                .map(s -> toSummaryDto(s, null, null, true))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<InterviewSessionSummaryDTO> listStudentSessions(UserPrincipal principal) {
        User student = requireAuthenticatedUser(principal);

        Map<Long, InterviewInvitation> invitationsBySession = new LinkedHashMap<>();
        for (InterviewInvitation inv : invitationRepository.findAllByStudent_IdAndIsActiveTrueOrderByCreatedAtDesc(student.getId())) {
            if (inv.getSession() != null) {
                invitationsBySession.putIfAbsent(inv.getSession().getId(), inv);
            }
        }

        Map<Long, InterviewParticipant> participantsBySession = new LinkedHashMap<>();
        for (InterviewParticipant part : participantRepository.findAllByStudent_IdAndIsActiveTrueOrderByCreatedAtDesc(student.getId())) {
            if (part.getSession() != null) {
                participantsBySession.putIfAbsent(part.getSession().getId(), part);
            }
        }

        Set<Long> sessionIds = new LinkedHashSet<>();
        sessionIds.addAll(invitationsBySession.keySet());
        sessionIds.addAll(participantsBySession.keySet());

        List<InterviewSessionSummaryDTO> result = new ArrayList<>();
        for (Long sessionId : sessionIds) {
            InterviewInvitation inv = invitationsBySession.get(sessionId);
            InterviewParticipant part = participantsBySession.get(sessionId);
            InterviewSession session = inv != null ? inv.getSession() : part.getSession();
            if (session == null || !Boolean.TRUE.equals(session.getIsActive())) {
                continue;
            }
            if (session.getStatus() == InterviewSessionStatus.DRAFT) {
                continue;
            }
            boolean includeCode = canExposeRoomCodeToStudent(session, inv, part);
            result.add(toSummaryDto(
                    session,
                    inv != null ? inv.getStatus() : null,
                    part != null ? part.getStatus() : null,
                    includeCode
            ));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public InterviewSessionDTO getSessionDetail(Long sessionId, UserPrincipal principal) {
        User user = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);

        if (canManageSession(session, principal)) {
            List<InterviewSessionQuestion> questions =
                    questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId);
            return toDetailDto(session, questions, true);
        }

        InterviewInvitation inv = invitationRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, user.getId())
                .orElse(null);
        InterviewParticipant part = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, user.getId())
                .orElse(null);

        if ((inv == null && part == null) || session.getStatus() == InterviewSessionStatus.DRAFT) {
            throw new AccessDeniedException("You do not have access to this interview session");
        }

        boolean exposeRoomCode = canExposeRoomCodeToStudent(session, inv, part);
        List<InterviewSessionQuestion> visibleQuestions = Boolean.TRUE.equals(session.getAllowQuestionNavigation())
                ? questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId)
                : List.of();
        return toStudentDetailDto(session, visibleQuestions, exposeRoomCode);
    }

    @Transactional
    public InterviewSessionDTO updateSession(Long sessionId, UpdateInterviewSessionRequest request, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot update a " + session.getStatus().name().toLowerCase() + " interview session");
        }

        if (request.title() != null) {
            String trimmed = request.title().trim();
            if (trimmed.isEmpty()) {
                throw new BadRequestException("Interview title cannot be blank");
            }
            session.setTitle(trimmed);
        }
        if (request.description() != null) {
            session.setDescription(trimToNull(request.description()));
        }

        LocalDateTime nextStart = request.scheduledStart() != null ? request.scheduledStart() : session.getScheduledStart();
        LocalDateTime nextEnd = request.scheduledEnd() != null ? request.scheduledEnd() : session.getScheduledEnd();
        if (nextStart != null && nextEnd != null && !nextEnd.isAfter(nextStart)) {
            throw new BadRequestException("Scheduled end time must be after scheduled start time");
        }
        session.setScheduledStart(nextStart);
        session.setScheduledEnd(nextEnd);

        if (request.durationMinutes() != null) {
            session.setDurationMinutes(request.durationMinutes());
        }
        if (request.allowQuestionNavigation() != null) {
            session.setAllowQuestionNavigation(request.allowQuestionNavigation());
        }
        if (request.roomMode() != null) {
            session.setRoomMode(request.roomMode());
        }
        if (request.status() != null) {
            if (request.status() == InterviewSessionStatus.CANCELLED) {
                throw new BadRequestException("Use cancel endpoint to cancel an interview session");
            }
            session.setStatus(request.status());
        }

        session = sessionRepository.save(session);
        List<InterviewSessionQuestion> questions =
                questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId);
        return toDetailDto(session, questions, true);
    }

    @Transactional
    public InterviewSessionDTO cancelSession(Long sessionId, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot cancel a completed interview session");
        }
        session.setStatus(InterviewSessionStatus.CANCELLED);
        session = sessionRepository.save(session);

        List<InterviewSessionQuestion> questions =
                questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId);
        return toDetailDto(session, questions, true);
    }

    @Transactional
    public InterviewSessionDTO setArchived(Long sessionId, boolean archived, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (archived && session.getStatus() == InterviewSessionStatus.IN_PROGRESS) {
            throw new BadRequestException("End or cancel the active interview before archiving it");
        }
        session.setArchived(archived);
        session = sessionRepository.save(session);

        List<InterviewSessionQuestion> questions =
                questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId);
        return toDetailDto(session, questions, true);
    }

    @Transactional
    public void deleteSession(Long sessionId, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getStatus() == InterviewSessionStatus.IN_PROGRESS) {
            session.setStatus(InterviewSessionStatus.CANCELLED);
        }
        session.setArchived(true);
        session.setIsActive(false);
        sessionRepository.save(session);

        List<InterviewInvitation> activeInvitations =
                invitationRepository.findAllBySession_IdAndIsActiveTrueOrderByCreatedAtDesc(sessionId);
        for (InterviewInvitation inv : activeInvitations) {
            inv.setIsActive(false);
        }
        if (!activeInvitations.isEmpty()) {
            invitationRepository.saveAll(activeInvitations);
        }

        List<InterviewParticipant> activeParticipants =
                participantRepository.findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(sessionId);
        for (InterviewParticipant part : activeParticipants) {
            part.setIsActive(false);
        }
        if (!activeParticipants.isEmpty()) {
            participantRepository.saveAll(activeParticipants);
        }
    }

    @Transactional(readOnly = true)
    public InterviewJoinResolveDTO resolveByCode(String rawCode, UserPrincipal principal) {
        User user = requireAuthenticatedUser(principal);
        String code = normalizeCode(rawCode);
        if (code.isEmpty()) {
            return deniedResolve(null, "INTERVIEW_NOT_FOUND", "Interview code is required.");
        }

        InterviewSession session = sessionRepository.findByRoomCodeIgnoreCaseAndIsActiveTrue(code).orElse(null);
        if (session == null) {
            return deniedResolve(null, "INTERVIEW_NOT_FOUND", "No live interview found for this code.");
        }

        return evaluateJoinEligibility(session, user, principal);
    }

    @Transactional
    public InterviewJoinResponseDTO joinByCode(String rawCode, UserPrincipal principal) {
        User user = requireAuthenticatedUser(principal);
        String code = normalizeCode(rawCode);
        if (code.isEmpty()) {
            throw new BadRequestException("Room code is required");
        }

        InterviewSession session = sessionRepository.findByRoomCodeIgnoreCaseAndIsActiveTrue(code)
                .orElseThrow(() -> new ResourceNotFoundException("No live interview found for this code"));

        InterviewJoinResolveDTO resolution = evaluateJoinEligibility(session, user, principal);
        if (resolution.isOwner()) {
            throw new BadRequestException("Interview owner should open the teacher room instead of joining as a student");
        }
        if (!resolution.canJoin()) {
            throw mapDenyReasonToException(resolution.denyReason(), resolution.denyMessage());
        }

        InterviewInvitation invitation = invitationRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(session.getId(), user.getId())
                .orElse(null);
        if (invitation != null && invitation.getStatus() == InterviewInvitationStatus.PENDING) {
            invitation.setStatus(InterviewInvitationStatus.ACCEPTED);
            invitation.setAcceptedAt(LocalDateTime.now());
            invitation = invitationRepository.save(invitation);
        }
        final InterviewInvitation linkedInvitation = invitation;

        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(session.getId(), user.getId())
                .orElseGet(() -> createWaitingParticipant(session, user, linkedInvitation));

        return toJoinResponse(session, participant);
    }

    @Transactional
    public void leaveSession(Long sessionId, UserPrincipal principal) {
        User user = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);

        if (canManageSession(session, principal)) {
            return;
        }
        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, user.getId())
                .orElseThrow(() -> new AccessDeniedException("You are not a participant in this interview session"));

        if (participant.getStatus() == InterviewParticipantStatus.CALLED
                || participant.getStatus() == InterviewParticipantStatus.IN_INTERVIEW) {
            participant.setStatus(InterviewParticipantStatus.WAITING);
            participantRepository.save(participant);
        }
    }

    @Transactional(readOnly = true)
    public InterviewJoinResponseDTO getMyParticipation(Long sessionId, UserPrincipal principal) {
        User user = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);

        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, user.getId())
                .orElseThrow(() -> new AccessDeniedException("You have not joined this interview session yet"));

        if (session.getStatus() == InterviewSessionStatus.CANCELLED) {
            throw new BadRequestException("This interview session has been cancelled");
        }
        if (participant.getStatus() == InterviewParticipantStatus.CANCELLED) {
            throw new AccessDeniedException("Your participation in this interview was cancelled");
        }

        return toJoinResponse(session, participant);
    }

    private InterviewJoinResponseDTO toJoinResponse(InterviewSession session, InterviewParticipant participant) {
        boolean isAdmittedOrDone = canExposeActiveQuestion(participant);
        boolean canExposeQuestions = isAdmittedOrDone && Boolean.TRUE.equals(session.getAllowQuestionNavigation());

        List<InterviewSessionQuestion> questions = canExposeQuestions
                ? questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(session.getId())
                : List.of();

        return new InterviewJoinResponseDTO(
                session.getId(),
                session.getTitle(),
                session.getOwner() != null ? session.getOwner().getFullName() : "",
                session.getRoomCode(),
                session.getStatus(),
                session.getEffectiveRoomMode(),
                participant.getId(),
                participant.getStatus(),
                participant.getQueueOrder(),
                Boolean.TRUE.equals(session.getAllowQuestionNavigation()),
                isAdmittedOrDone ? session.getActiveQuestionId() : null,
                questions.stream().map(q -> toQuestionDto(q, false)).toList()
        );
    }

    private boolean canExposeActiveQuestion(InterviewParticipant participant) {
        InterviewParticipantStatus status = participant.getStatus();
        return status == InterviewParticipantStatus.CALLED
                || status == InterviewParticipantStatus.IN_INTERVIEW
                || status == InterviewParticipantStatus.COMPLETED;
    }

    private InterviewParticipant createWaitingParticipant(
            InterviewSession session,
            User student,
            InterviewInvitation invitation
    ) {
        int nextOrder = participantRepository.findMaxQueueOrderBySessionId(session.getId()) + 1;
        InterviewParticipant participant = new InterviewParticipant();
        participant.setSession(session);
        participant.setStudent(student);
        participant.setInvitation(invitation);
        participant.setStatus(InterviewParticipantStatus.WAITING);
        participant.setQueueOrder(nextOrder);
        participant.setJoinedAt(Instant.now());
        return participantRepository.save(participant);
    }

    private InterviewJoinResolveDTO evaluateJoinEligibility(
            InterviewSession session,
            User user,
            UserPrincipal principal
    ) {
        boolean isOwner = canManageSession(session, principal);
        InterviewInvitation invitation = invitationRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(session.getId(), user.getId())
                .orElse(null);
        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(session.getId(), user.getId())
                .orElse(null);

        InterviewInvitationStatus invStatus = invitation != null ? invitation.getStatus() : null;
        InterviewParticipantStatus partStatus = participant != null ? participant.getStatus() : null;
        Long partId = participant != null ? participant.getId() : null;

        if (session.getStatus() == InterviewSessionStatus.CANCELLED) {
            return buildResolve(session, isOwner, false, "INTERVIEW_CANCELLED",
                    "This interview session has been cancelled.", invStatus, partStatus, partId);
        }
        if (session.getStatus() == InterviewSessionStatus.COMPLETED) {
            return buildResolve(session, isOwner, false, "INTERVIEW_COMPLETED",
                    "This interview session has already been completed.", invStatus, partStatus, partId);
        }

        if (isOwner) {
            return buildResolve(session, true, true, null, null, invStatus, partStatus, partId);
        }

        if (session.getStatus() == InterviewSessionStatus.DRAFT) {
            return buildResolve(session, false, false, "INTERVIEW_NOT_READY",
                    "This interview session is not open yet.", invStatus, partStatus, partId);
        }

        LocalDateTime now = LocalDateTime.now();
        if (session.getScheduledEnd() != null && now.isAfter(session.getScheduledEnd())) {
            return buildResolve(session, false, false, "INTERVIEW_EXPIRED",
                    "The scheduled window for this interview has ended.", invStatus, partStatus, partId);
        }
        if (session.getStatus() == InterviewSessionStatus.SCHEDULED
                && session.getScheduledStart() != null
                && now.isBefore(session.getScheduledStart())) {
            return buildResolve(session, false, false, "INTERVIEW_NOT_YET_AVAILABLE",
                    "This interview has not opened yet.", invStatus, partStatus, partId);
        }

        if (participant != null) {
            if (participant.getStatus() == InterviewParticipantStatus.CANCELLED) {
                return buildResolve(session, false, false, "PARTICIPANT_CANCELLED",
                        "Your participation in this interview was cancelled.", invStatus, partStatus, partId);
            }
            if (participant.getStatus() == InterviewParticipantStatus.COMPLETED) {
                return buildResolve(session, false, false, "PARTICIPANT_COMPLETED",
                        "You have already completed this interview.", invStatus, partStatus, partId);
            }
        }

        // Any authenticated student who holds a valid join link / room code can enter the WAITING room
        // for the teacher to accept, unless their invitation was explicitly revoked/declined/expired.
        if (invitation == null) {
            return buildResolve(session, false, true, null, null, null, partStatus, partId);
        }

        return switch (invitation.getStatus()) {
            case REVOKED -> buildResolve(session, false, false, "INVITATION_REVOKED",
                    "Your invitation to this interview was revoked.", invStatus, partStatus, partId);
            case REJECTED -> buildResolve(session, false, false, "INVITATION_REJECTED",
                    "You previously declined this interview invitation.", invStatus, partStatus, partId);
            case EXPIRED -> buildResolve(session, false, false, "INVITATION_EXPIRED",
                    "Your invitation to this interview has expired.", invStatus, partStatus, partId);
            case COMPLETED -> buildResolve(session, false, false, "PARTICIPANT_COMPLETED",
                    "You have already completed this interview.", invStatus, partStatus, partId);
            case PENDING, ACCEPTED -> {
                if (invitation.getExpiresAt() != null && invitation.getExpiresAt().isBefore(now)) {
                    yield buildResolve(session, false, false, "INVITATION_EXPIRED",
                            "Your invitation to this interview has expired.", invStatus, partStatus, partId);
                }
                yield buildResolve(session, false, true, null, null, invStatus, partStatus, partId);
            }
        };
    }

    private RuntimeException mapDenyReasonToException(String denyReason, String message) {
        if ("INTERVIEW_NOT_FOUND".equals(denyReason)) {
            return new ResourceNotFoundException(message);
        }
        if ("INVITATION_REQUIRED".equals(denyReason)
                || "INVITATION_REVOKED".equals(denyReason)
                || "INVITATION_REJECTED".equals(denyReason)
                || "INVITATION_NOT_ACCEPTED".equals(denyReason)) {
            return new AccessDeniedException(message);
        }
        return new BadRequestException(message);
    }

    private List<InterviewSessionQuestion> saveInitialQuestions(
            InterviewSession session,
            List<InterviewSessionQuestionInput> inputs
    ) {
        if (inputs == null || inputs.isEmpty()) {
            return List.of();
        }
        List<InterviewSessionQuestion> saved = new ArrayList<>();
        Set<Long> seenSourceIds = new HashSet<>();
        int order = 1;

        for (InterviewSessionQuestionInput input : inputs) {
            if (input == null) {
                continue;
            }
            String text = trimToNull(input.questionText());
            String type = trimToNull(input.questionType());
            String topic = trimToNull(input.topic());
            BigDecimal maxScore = input.maxScore();

            if (input.sourceQuestionId() != null) {
                if (!seenSourceIds.add(input.sourceQuestionId())) {
                    throw new BadRequestException("Duplicate question from Question Bank: " + input.sourceQuestionId());
                }
                Question source = bankQuestionRepository.findById(input.sourceQuestionId())
                        .filter(q -> Boolean.TRUE.equals(q.getIsActive()))
                        .orElseThrow(() -> new ResourceNotFoundException(
                                "Question not found in Question Bank: " + input.sourceQuestionId()));

                if (text == null) {
                    text = trimToNull(source.getContent());
                }
                type = mapBankQuestionType(source.getType());
                if (topic == null) {
                    topic = source.getTopic();
                }
                if (maxScore == null) {
                    maxScore = source.getPoints() > 0 ? BigDecimal.valueOf(source.getPoints()) : BigDecimal.TEN;
                }
            } else {
                type = normalizeCustomQuestionType(type);
                if (maxScore == null) {
                    maxScore = BigDecimal.TEN;
                }
            }

            if (text == null) {
                throw new BadRequestException("Question text is required");
            }
            if (maxScore.compareTo(BigDecimal.ZERO) <= 0) {
                throw new BadRequestException("Question maxScore must be greater than 0");
            }

            InterviewSessionQuestion entity = new InterviewSessionQuestion();
            entity.setSession(session);
            entity.setSourceQuestionId(input.sourceQuestionId());
            entity.setQuestionText(text);
            entity.setQuestionType(type);
            entity.setTopic(topic);
            entity.setEvaluationCriteria(trimToNull(input.evaluationCriteria()));
            entity.setTimeLimitSeconds(input.timeLimitSeconds());
            entity.setMaxScore(maxScore);
            entity.setDisplayOrder(order++);
            saved.add(questionRepository.save(entity));
        }

        return saved;
    }

    /**
     * Approved rule: MULTIPLE_CHOICE questions imported from Question Bank are converted to ORAL
     * with only a text snapshot (never copying MCQ choices).
     */
    private String mapBankQuestionType(QuestionType bankType) {
        if (bankType == null || bankType == QuestionType.MULTIPLE_CHOICE) {
            return "ORAL";
        }
        return bankType.name();
    }

    private String normalizeCustomQuestionType(String rawType) {
        if (rawType == null) {
            return "ORAL";
        }
        String normalized = rawType.trim().toUpperCase(Locale.ROOT);
        if (!SUPPORTED_CUSTOM_TYPES.contains(normalized)) {
            throw new BadRequestException("Unsupported interview question type: " + rawType);
        }
        return normalized;
    }

    private InterviewSessionStatus resolveInitialStatus(CreateInterviewSessionRequest request) {
        if (request.initialStatus() != null) {
            if (request.initialStatus() == InterviewSessionStatus.COMPLETED
                    || request.initialStatus() == InterviewSessionStatus.CANCELLED) {
                throw new BadRequestException("Cannot create an interview directly in " + request.initialStatus() + " status");
            }
            return request.initialStatus();
        }
        return request.scheduledStart() != null
                ? InterviewSessionStatus.SCHEDULED
                : InterviewSessionStatus.WAITING;
    }

    private String generateUniqueRoomCode() {
        for (int attempt = 0; attempt < 25; attempt++) {
            StringBuilder sb = new StringBuilder(ROOM_CODE_LENGTH);
            for (int i = 0; i < ROOM_CODE_LENGTH; i++) {
                sb.append(ROOM_CODE_ALPHABET.charAt(SECURE_RANDOM.nextInt(ROOM_CODE_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (!sessionRepository.existsByRoomCodeIgnoreCase(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to generate a unique interview room code");
    }

    private InterviewSession requireActiveSession(Long sessionId) {
        return sessionRepository.findByIdAndIsActiveTrue(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview session not found"));
    }

    private InterviewSession requireManageableSession(Long sessionId, UserPrincipal principal) {
        requireManager(principal);
        InterviewSession session = requireActiveSession(sessionId);
        if (!canManageSession(session, principal)) {
            throw new AccessDeniedException("You are not authorized to manage this interview session");
        }
        return session;
    }

    private boolean canManageSession(InterviewSession session, UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || !hasManagerRole(principal.getUser())) {
            return false;
        }
        if (examAccessGuard.isAdmin(principal)) {
            return true;
        }
        return session.getOwner() != null
                && Objects.equals(session.getOwner().getId(), principal.getUser().getId());
    }

    private User requireManager(UserPrincipal principal) {
        User user = requireAuthenticatedUser(principal);
        if (!hasManagerRole(user)) {
            throw new AccessDeniedException("Only ADMIN or TEACHER can manage live interviews");
        }
        return user;
    }

    private boolean hasManagerRole(User user) {
        if (user.getRoles() == null) {
            return false;
        }
        return user.getRoles().stream()
                .anyMatch(r -> "ADMIN".equals(r.getName()) || "TEACHER".equals(r.getName()));
    }

    private User requireAuthenticatedUser(UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || !Boolean.TRUE.equals(principal.getUser().getIsActive())) {
            throw new AccessDeniedException("Authentication required");
        }
        return principal.getUser();
    }

    private InterviewJoinResolveDTO deniedResolve(
            InterviewSession session,
            String denyReason,
            String denyMessage
    ) {
        return new InterviewJoinResolveDTO(
                session != null ? session.getId() : null,
                session != null ? session.getTitle() : null,
                session != null ? session.getDescription() : null,
                session != null && session.getOwner() != null ? session.getOwner().getFullName() : null,
                session != null ? session.getRoomCode() : null,
                session != null ? session.getScheduledStart() : null,
                session != null ? session.getScheduledEnd() : null,
                session != null ? session.getStatus() : null,
                false,
                false,
                denyReason,
                denyMessage,
                null,
                null,
                null
        );
    }

    private InterviewJoinResolveDTO buildResolve(
            InterviewSession session,
            boolean isOwner,
            boolean canJoin,
            String denyReason,
            String denyMessage,
            InterviewInvitationStatus invStatus,
            InterviewParticipantStatus partStatus,
            Long participantId
    ) {
        return new InterviewJoinResolveDTO(
                session.getId(),
                session.getTitle(),
                session.getDescription(),
                session.getOwner() != null ? session.getOwner().getFullName() : "",
                canJoin ? session.getRoomCode() : null,
                session.getScheduledStart(),
                session.getScheduledEnd(),
                session.getStatus(),
                isOwner,
                canJoin,
                denyReason,
                denyMessage,
                invStatus,
                partStatus,
                participantId
        );
    }

    private InterviewSessionSummaryDTO toSummaryDto(
            InterviewSession session,
            InterviewInvitationStatus myInvitationStatus,
            InterviewParticipantStatus myParticipantStatus,
            boolean exposeRoomCode
    ) {
        long qCount = questionRepository.countBySession_IdAndIsActiveTrue(session.getId());
        boolean isManagerView = myInvitationStatus == null && myParticipantStatus == null;
        long partCount = isManagerView ? participantRepository.countBySession_IdAndIsActiveTrue(session.getId()) : 0L;
        long invCount = isManagerView ? invitationRepository.countBySession_IdAndIsActiveTrue(session.getId()) : 0L;

        return new InterviewSessionSummaryDTO(
                session.getId(),
                session.getTitle(),
                session.getDescription(),
                session.getOwner() != null ? session.getOwner().getId() : null,
                session.getOwner() != null ? session.getOwner().getFullName() : "",
                exposeRoomCode ? session.getRoomCode() : null,
                exposeRoomCode ? "/interviews/join?code=" + session.getRoomCode() : null,
                session.getScheduledStart(),
                session.getScheduledEnd(),
                session.getDurationMinutes(),
                session.getStatus(),
                session.getEffectiveRoomMode(),
                session.isArchivedFlag(),
                qCount,
                partCount,
                invCount,
                myInvitationStatus,
                myParticipantStatus,
                session.getCreatedAt()
        );
    }

    private InterviewSessionDTO toDetailDto(
            InterviewSession session,
            List<InterviewSessionQuestion> questions,
            boolean includeCriteria
    ) {
        return new InterviewSessionDTO(
                session.getId(),
                session.getTitle(),
                session.getDescription(),
                session.getOwner() != null ? session.getOwner().getId() : null,
                session.getOwner() != null ? session.getOwner().getFullName() : "",
                session.getOwner() != null ? session.getOwner().getEmail() : "",
                session.getRoomCode(),
                "/interviews/join?code=" + session.getRoomCode(),
                session.getScheduledStart(),
                session.getScheduledEnd(),
                session.getDurationMinutes(),
                session.getStatus(),
                session.getEffectiveRoomMode(),
                session.isArchivedFlag(),
                Boolean.TRUE.equals(session.getAllowQuestionNavigation()),
                questions.size(),
                participantRepository.countBySession_IdAndIsActiveTrue(session.getId()),
                invitationRepository.countBySession_IdAndIsActiveTrue(session.getId()),
                session.getCreatedAt(),
                session.getUpdatedAt(),
                questions.stream().map(q -> toQuestionDto(q, includeCriteria)).toList()
        );
    }

    private InterviewSessionDTO toStudentDetailDto(
            InterviewSession session,
            List<InterviewSessionQuestion> questions,
            boolean exposeRoomCode
    ) {
        long qCount = questionRepository.countBySession_IdAndIsActiveTrue(session.getId());
        return new InterviewSessionDTO(
                session.getId(),
                session.getTitle(),
                session.getDescription(),
                session.getOwner() != null ? session.getOwner().getId() : null,
                session.getOwner() != null ? session.getOwner().getFullName() : "",
                null,
                exposeRoomCode ? session.getRoomCode() : null,
                exposeRoomCode ? "/interviews/join?code=" + session.getRoomCode() : null,
                session.getScheduledStart(),
                session.getScheduledEnd(),
                session.getDurationMinutes(),
                session.getStatus(),
                session.getEffectiveRoomMode(),
                session.isArchivedFlag(),
                Boolean.TRUE.equals(session.getAllowQuestionNavigation()),
                qCount,
                0L,
                0L,
                session.getCreatedAt(),
                session.getUpdatedAt(),
                questions.stream().map(q -> toQuestionDto(q, false)).toList()
        );
    }

    private InterviewSessionQuestionDTO toQuestionDto(InterviewSessionQuestion entity, boolean includeCriteria) {
        return new InterviewSessionQuestionDTO(
                entity.getId(),
                entity.getSession().getId(),
                entity.getSourceQuestionId(),
                entity.getQuestionText(),
                entity.getQuestionType(),
                entity.getTopic(),
                includeCriteria ? entity.getEvaluationCriteria() : null,
                entity.getTimeLimitSeconds(),
                entity.getMaxScore(),
                entity.getDisplayOrder()
        );
    }

    private boolean canExposeRoomCodeToStudent(
            InterviewSession session,
            InterviewInvitation inv,
            InterviewParticipant part
    ) {
        if (session.getStatus() == InterviewSessionStatus.DRAFT
                || session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            return false;
        }
        if (part != null
                && part.getStatus() != InterviewParticipantStatus.CANCELLED
                && part.getStatus() != InterviewParticipantStatus.COMPLETED) {
            return true;
        }
        return inv != null
                && inv.getStatus() == InterviewInvitationStatus.ACCEPTED
                && (inv.getExpiresAt() == null || !inv.getExpiresAt().isBefore(LocalDateTime.now()));
    }

    private String normalizeCode(String raw) {
        return raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
