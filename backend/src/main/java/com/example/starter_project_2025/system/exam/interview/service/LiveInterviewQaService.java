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
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class LiveInterviewQaService {

    private static final Set<String> SUPPORTED_CUSTOM_TYPES = Set.of("ORAL", "ESSAY", "CODING");

    private final InterviewSessionRepository sessionRepository;
    private final InterviewSessionQuestionRepository questionRepository;
    private final InterviewParticipantRepository participantRepository;
    private final InterviewAnswerEvaluationRepository evaluationRepository;
    private final QuestionRepository bankQuestionRepository;
    private final ExamAccessGuard examAccessGuard;

    @Transactional
    public List<InterviewSessionQuestionDTO> listSessionQuestions(Long sessionId, UserPrincipal principal) {
        requireManageableSession(sessionId, principal);
        return questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId)
                .stream()
                .map(q -> toQuestionDto(q, true))
                .toList();
    }

    @Transactional
    public Long setActiveQuestion(Long sessionId, Long questionId, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot change active question on a "
                    + session.getStatus().name().toLowerCase() + " session");
        }

        if (questionId != null) {
            questionRepository.findByIdAndSession_IdAndIsActiveTrue(questionId, sessionId)
                    .orElseThrow(() -> new ResourceNotFoundException("Interview question not found in this session"));
        }

        session.setEffectivePushedQuestionIds(questionId != null ? List.of(questionId) : List.of());
        sessionRepository.save(session);
        return questionId;
    }

    @Transactional
    public List<Long> setPushedQuestions(Long sessionId, List<Long> questionIds, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot change pushed questions on a "
                    + session.getStatus().name().toLowerCase() + " session");
        }

        List<Long> normalized = new ArrayList<>();
        if (questionIds != null && !questionIds.isEmpty()) {
            Set<Long> validIds = questionRepository
                    .findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId)
                    .stream()
                    .map(InterviewSessionQuestion::getId)
                    .collect(Collectors.toSet());
            Set<Long> seen = new LinkedHashSet<>();
            for (Long qId : questionIds) {
                if (qId == null) continue;
                if (!validIds.contains(qId)) {
                    throw new ResourceNotFoundException("Interview question not found in this session: " + qId);
                }
                if (seen.add(qId)) {
                    normalized.add(qId);
                }
            }
        }

        session.setEffectivePushedQuestionIds(normalized);
        sessionRepository.save(session);
        return session.getEffectivePushedQuestionIds();
    }

    @Transactional
    public InterviewSessionQuestionDTO addSessionQuestion(
            Long sessionId,
            InterviewSessionQuestionInput input,
            UserPrincipal principal
    ) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot add questions to a "
                    + session.getStatus().name().toLowerCase() + " session");
        }
        if (input == null) {
            throw new BadRequestException("Question details are required");
        }

        String text = trimToNull(input.questionText());
        String type = trimToNull(input.questionType());
        String topic = trimToNull(input.topic());
        BigDecimal maxScore = input.maxScore();

        if (input.sourceQuestionId() != null) {
            if (questionRepository.existsBySession_IdAndSourceQuestionIdAndIsActiveTrue(
                    sessionId, input.sourceQuestionId())) {
                throw new BadRequestException("Question from Question Bank already exists in this session");
            }
            Question source = bankQuestionRepository.findById(input.sourceQuestionId())
                    .filter(q -> Boolean.TRUE.equals(q.getIsActive()))
                    .orElseThrow(() -> new ResourceNotFoundException("Question not found in Question Bank"));

            if (text == null) {
                text = trimToNull(source.getContent());
            }
            type = source.getType() == null || source.getType() == QuestionType.MULTIPLE_CHOICE
                    ? "ORAL"
                    : source.getType().name();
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

        List<InterviewSessionQuestion> existing =
                questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId);
        int nextOrder = existing.stream()
                .mapToInt(InterviewSessionQuestion::getDisplayOrder)
                .max()
                .orElse(0) + 1;

        InterviewSessionQuestion entity = new InterviewSessionQuestion();
        entity.setSession(session);
        entity.setSourceQuestionId(input.sourceQuestionId());
        entity.setQuestionText(text);
        entity.setQuestionType(type);
        entity.setTopic(topic);
        entity.setEvaluationCriteria(trimToNull(input.evaluationCriteria()));
        entity.setTimeLimitSeconds(input.timeLimitSeconds());
        entity.setMaxScore(maxScore);
        entity.setDisplayOrder(nextOrder);

        entity = questionRepository.save(entity);
        return toQuestionDto(entity, true);
    }

    @Transactional(readOnly = true)
    public ParticipantEvaluationSummaryDTO getParticipantEvaluations(
            Long sessionId,
            Long participantId,
            UserPrincipal principal
    ) {
        InterviewSession session = requireManageableSession(sessionId, principal);
        InterviewParticipant participant = participantRepository
                .findByIdAndSession_IdAndIsActiveTrue(participantId, sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Participant not found in this interview session"));

        return buildEvaluationSummary(session, participant, true, null);
    }

    @Transactional
    public ParticipantEvaluationSummaryDTO evaluateQuestion(
            Long sessionId,
            Long participantId,
            Long questionId,
            EvaluateInterviewQuestionRequest request,
            UserPrincipal principal
    ) {
        User teacher = requireManager(principal);
        InterviewSession session = requireManageableSession(sessionId, principal);
        InterviewParticipant participant = participantRepository
                .findByIdAndSession_IdAndIsActiveTrue(participantId, sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Participant not found in this interview session"));

        InterviewSessionQuestion question = questionRepository
                .findByIdAndSession_IdAndIsActiveTrue(questionId, sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Question not found in this interview session"));

        if (request == null) {
            throw new BadRequestException("Evaluation payload is required");
        }

        InterviewEvaluationStatus status = request.evaluationStatus();
        BigDecimal score = request.score();

        if (status == InterviewEvaluationStatus.SKIPPED) {
            score = null;
        } else {
            InterviewScoringCalculator.validateQuestionScore(score, question.getMaxScore());
            if (status == null) {
                status = (score != null || trimToNull(request.feedback()) != null)
                        ? InterviewEvaluationStatus.GRADED
                        : InterviewEvaluationStatus.PENDING;
            }
        }

        InterviewAnswerEvaluation evaluation = evaluationRepository
                .findByParticipant_IdAndQuestion_IdAndIsActiveTrue(participantId, questionId)
                .orElseGet(() -> {
                    InterviewAnswerEvaluation fresh = new InterviewAnswerEvaluation();
                    fresh.setParticipant(participant);
                    fresh.setQuestion(question);
                    fresh.setAnswerStatus(InterviewAnswerStatus.DRAFT);
                    return fresh;
                });

        evaluation.setScore(score);
        evaluation.setFeedback(trimToNull(request.feedback()));
        evaluation.setEvaluationStatus(status);
        evaluation.setGradedAt(Instant.now());
        evaluationRepository.save(evaluation);

        recalculateParticipantTotals(session, participant, teacher.getId());
        return buildEvaluationSummary(session, participant, true, null);
    }

    @Transactional
    public ParticipantEvaluationSummaryDTO saveOverallEvaluation(
            Long sessionId,
            Long participantId,
            SaveOverallEvaluationRequest request,
            UserPrincipal principal
    ) {
        User teacher = requireManager(principal);
        InterviewSession session = requireManageableSession(sessionId, principal);
        InterviewParticipant participant = participantRepository
                .findByIdAndSession_IdAndIsActiveTrue(participantId, sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Participant not found in this interview session"));

        participant.setOverallFeedback(request != null ? trimToNull(request.overallFeedback()) : null);
        participant.setEvaluatedBy(teacher.getId());
        participant.setEvaluatedAt(Instant.now());
        recalculateParticipantTotals(session, participant, teacher.getId());

        return buildEvaluationSummary(session, participant, true, null);
    }

    @Transactional(readOnly = true)
    public ParticipantEvaluationSummaryDTO getMyQa(Long sessionId, UserPrincipal principal) {
        User student = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);

        if (session.getStatus() == InterviewSessionStatus.DRAFT
                || session.getStatus() == InterviewSessionStatus.CANCELLED) {
            throw new BadRequestException("This interview session is not available");
        }

        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, student.getId())
                .orElseThrow(() -> new AccessDeniedException("You are not a participant in this interview session"));

        if (participant.getStatus() == InterviewParticipantStatus.CANCELLED) {
            throw new AccessDeniedException("Your participation in this interview was cancelled");
        }

        List<InterviewSessionQuestion> allQuestions =
                questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(sessionId);
        List<InterviewAnswerEvaluation> allEvals =
                evaluationRepository.findAllByParticipant_IdAndIsActiveTrueOrderByIdAsc(participant.getId());

        Set<Long> answeredOrGradedQuestionIds = allEvals.stream()
                .filter(e -> e.getQuestion() != null)
                .map(e -> e.getQuestion().getId())
                .collect(Collectors.toSet());

        Set<Long> pushedQuestionIds = new LinkedHashSet<>(session.getEffectivePushedQuestionIds());
        boolean allowNav = Boolean.TRUE.equals(session.getAllowQuestionNavigation());
        boolean isAdmittedOrDone = participant.getStatus() == InterviewParticipantStatus.CALLED
                || participant.getStatus() == InterviewParticipantStatus.IN_INTERVIEW
                || participant.getStatus() == InterviewParticipantStatus.COMPLETED;

        List<InterviewSessionQuestion> visibleQuestions = allQuestions.stream()
                .filter(q -> {
                    if (allowNav) {
                        return true;
                    }
                    if (!isAdmittedOrDone) {
                        return false;
                    }
                    return pushedQuestionIds.contains(q.getId())
                            || Objects.equals(q.getId(), session.getActiveQuestionId())
                            || answeredOrGradedQuestionIds.contains(q.getId());
                })
                .toList();

        return buildEvaluationSummary(session, participant, false, visibleQuestions);
    }

    @Transactional
    public ParticipantEvaluationSummaryDTO saveMyAnswer(
            Long sessionId,
            Long questionId,
            SaveInterviewAnswerRequest request,
            UserPrincipal principal
    ) {
        User student = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);

        if (session.getStatus() == InterviewSessionStatus.DRAFT
                || session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot submit answers because the interview session is "
                    + session.getStatus().name().toLowerCase());
        }

        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, student.getId())
                .orElseThrow(() -> new AccessDeniedException("You are not a participant in this interview session"));

        if (participant.getStatus() != InterviewParticipantStatus.CALLED
                && participant.getStatus() != InterviewParticipantStatus.IN_INTERVIEW) {
            throw new BadRequestException("You can only answer questions while admitted to the live interview");
        }

        InterviewSessionQuestion question = questionRepository
                .findByIdAndSession_IdAndIsActiveTrue(questionId, sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Question not found in this interview session"));

        Optional<InterviewAnswerEvaluation> existingOpt = evaluationRepository
                .findByParticipant_IdAndQuestion_IdAndIsActiveTrue(participant.getId(), questionId);

        boolean isQuestionPushed = session.getEffectivePushedQuestionIds().contains(questionId)
                || Objects.equals(session.getActiveQuestionId(), questionId);
        if (!Boolean.TRUE.equals(session.getAllowQuestionNavigation())
                && !isQuestionPushed
                && existingOpt.isEmpty()) {
            throw new AccessDeniedException("Teacher has not unlocked this question for answering");
        }

        InterviewAnswerEvaluation evaluation = existingOpt.orElseGet(() -> {
            InterviewAnswerEvaluation fresh = new InterviewAnswerEvaluation();
            fresh.setParticipant(participant);
            fresh.setQuestion(question);
            fresh.setEvaluationStatus(InterviewEvaluationStatus.PENDING);
            return fresh;
        });

        evaluation.setAnswerText(request != null ? request.answerText() : null);
        evaluation.setAnswerStatus(request != null && request.answerStatus() != null
                ? request.answerStatus()
                : InterviewAnswerStatus.DRAFT);
        evaluation.setAnsweredAt(Instant.now());
        evaluationRepository.save(evaluation);

        return getMyQa(sessionId, principal);
    }

    private void recalculateParticipantTotals(
            InterviewSession session,
            InterviewParticipant participant,
            Long evaluatorId
    ) {
        List<InterviewSessionQuestion> questions =
                questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(session.getId());
        List<InterviewAnswerEvaluation> evals =
                evaluationRepository.findAllByParticipant_IdAndIsActiveTrueOrderByIdAsc(participant.getId());

        InterviewScoringCalculator.ScoreTotals totals = InterviewScoringCalculator.calculate(questions, evals);
        participant.setRawEarnedScore(totals.earnedRaw());
        participant.setRawMaxScore(totals.maxRaw());
        participant.setTotalScore(totals.normalizedOutOfTen());
        participant.setEvaluatedBy(evaluatorId);
        participant.setEvaluatedAt(Instant.now());
        participantRepository.save(participant);
    }

    private ParticipantEvaluationSummaryDTO buildEvaluationSummary(
            InterviewSession session,
            InterviewParticipant participant,
            boolean isTeacherView,
            List<InterviewSessionQuestion> overrideVisibleQuestions
    ) {
        List<InterviewSessionQuestion> questions = overrideVisibleQuestions != null
                ? overrideVisibleQuestions
                : questionRepository.findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(session.getId());

        Map<Long, InterviewAnswerEvaluation> evalByQuestionId = evaluationRepository
                .findAllByParticipant_IdAndIsActiveTrueOrderByIdAsc(participant.getId())
                .stream()
                .filter(e -> e.getQuestion() != null && e.getQuestion().getId() != null)
                .collect(Collectors.toMap(
                        e -> e.getQuestion().getId(),
                        Function.identity(),
                        (first, second) -> second
                ));

        List<InterviewQuestionEvaluationItemDTO> items = questions.stream()
                .map(q -> {
                    InterviewAnswerEvaluation ev = evalByQuestionId.get(q.getId());
                    return new InterviewQuestionEvaluationItemDTO(
                            q.getId(),
                            q.getSourceQuestionId(),
                            q.getQuestionText(),
                            q.getQuestionType(),
                            q.getTopic(),
                            isTeacherView ? q.getEvaluationCriteria() : null,
                            q.getTimeLimitSeconds(),
                            q.getMaxScore(),
                            q.getDisplayOrder(),
                            ev != null ? ev.getId() : null,
                            ev != null ? ev.getAnswerText() : null,
                            ev != null ? ev.getAnswerStatus() : null,
                            ev != null ? ev.getAnsweredAt() : null,
                            ev != null ? ev.getScore() : null,
                            ev != null ? ev.getFeedback() : null,
                            ev != null ? ev.getEvaluationStatus() : InterviewEvaluationStatus.PENDING,
                            ev != null ? ev.getGradedAt() : null
                    );
                })
                .toList();

        User student = participant.getStudent();
        boolean canExposeActiveId = isTeacherView
                || participant.getStatus() == InterviewParticipantStatus.CALLED
                || participant.getStatus() == InterviewParticipantStatus.IN_INTERVIEW
                || participant.getStatus() == InterviewParticipantStatus.COMPLETED;

        return new ParticipantEvaluationSummaryDTO(
                session.getId(),
                session.getTitle(),
                participant.getId(),
                student != null ? student.getId() : null,
                student != null ? student.getFullName() : "Unknown",
                isTeacherView && student != null ? student.getEmail() : null,
                participant.getStatus(),
                Boolean.TRUE.equals(session.getAllowQuestionNavigation()),
                canExposeActiveId ? session.getActiveQuestionId() : null,
                canExposeActiveId ? session.getEffectivePushedQuestionIds() : List.of(),
                participant.getTotalScore(),
                participant.getRawEarnedScore(),
                participant.getRawMaxScore(),
                participant.getOverallFeedback(),
                participant.getEvaluatedAt(),
                items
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

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
