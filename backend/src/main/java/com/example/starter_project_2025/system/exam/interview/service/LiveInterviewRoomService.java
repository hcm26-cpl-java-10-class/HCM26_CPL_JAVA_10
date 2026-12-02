package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewParticipantDTO;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewRoomStateDTO;
import com.example.starter_project_2025.system.exam.interview.signaling.LiveInterviewGroupSignalingHandler;
import com.example.starter_project_2025.system.exam.interview.signaling.LiveInterviewSignalingHandler;
import com.example.starter_project_2025.system.rbac.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class LiveInterviewRoomService {

    private final InterviewSessionRepository sessionRepository;
    private final InterviewParticipantRepository participantRepository;
    private final ExamAccessGuard examAccessGuard;
    private final LiveInterviewSignalingHandler signalingHandler;
    private final LiveInterviewGroupSignalingHandler groupSignalingHandler;

    @Transactional(readOnly = true)
    public List<InterviewParticipantDTO> listParticipants(Long sessionId, UserPrincipal principal) {
        requireManageableSession(sessionId, principal);
        return participantRepository
                .findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(sessionId)
                .stream()
                .map(p -> toParticipantDto(p, true))
                .toList();
    }

    @Transactional(readOnly = true)
    public InterviewRoomStateDTO getRoomState(Long sessionId, UserPrincipal principal) {
        User user = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);
        InterviewRoomMode roomMode = session.getEffectiveRoomMode();

        if (canManageSession(session, principal)) {
            List<InterviewParticipantDTO> all = participantRepository
                    .findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(sessionId)
                    .stream()
                    .map(p -> toParticipantDto(p, true))
                    .toList();

            List<InterviewParticipantDTO> activeList = all.stream()
                    .filter(p -> p.status() == InterviewParticipantStatus.IN_INTERVIEW
                            || p.status() == InterviewParticipantStatus.CALLED)
                    .toList();
            InterviewParticipantDTO active = activeList.isEmpty() ? null : activeList.get(0);

            return new InterviewRoomStateDTO(
                    session.getId(),
                    session.getTitle(),
                    session.getDescription(),
                    session.getOwner() != null ? session.getOwner().getFullName() : "",
                    session.getRoomCode(),
                    "/interviews/join?code=" + session.getRoomCode(),
                    session.getStatus(),
                    roomMode,
                    true,
                    Boolean.TRUE.equals(session.getAllowQuestionNavigation()),
                    session.getActiveQuestionId(),
                    session.getEffectivePushedQuestionIds(),
                    active,
                    activeList,
                    null,
                    all
            );
        }

        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, user.getId())
                .orElseThrow(() -> new AccessDeniedException("You are not a participant in this interview session"));

        if (participant.getStatus() == InterviewParticipantStatus.CANCELLED) {
            throw new AccessDeniedException("Your participation in this interview was cancelled");
        }
        if (session.getStatus() == InterviewSessionStatus.DRAFT) {
            throw new AccessDeniedException("This interview session is not open yet");
        }

        boolean exposeCode = session.getStatus() != InterviewSessionStatus.CANCELLED
                && session.getStatus() != InterviewSessionStatus.COMPLETED
                && participant.getStatus() != InterviewParticipantStatus.COMPLETED;

        List<InterviewParticipantDTO> groupPeers = List.of();
        if (roomMode == InterviewRoomMode.GROUP
                && (participant.getStatus() == InterviewParticipantStatus.CALLED
                || participant.getStatus() == InterviewParticipantStatus.IN_INTERVIEW)) {
            groupPeers = participantRepository
                    .findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(sessionId)
                    .stream()
                    .filter(p -> p.getStatus() == InterviewParticipantStatus.CALLED
                            || p.getStatus() == InterviewParticipantStatus.IN_INTERVIEW)
                    .map(p -> toParticipantDto(p, false))
                    .toList();
        }

        boolean canExposeQuestions = participant.getStatus() == InterviewParticipantStatus.CALLED
                || participant.getStatus() == InterviewParticipantStatus.IN_INTERVIEW
                || participant.getStatus() == InterviewParticipantStatus.COMPLETED;

        return new InterviewRoomStateDTO(
                session.getId(),
                session.getTitle(),
                session.getDescription(),
                session.getOwner() != null ? session.getOwner().getFullName() : "",
                exposeCode ? session.getRoomCode() : null,
                exposeCode ? "/interviews/join?code=" + session.getRoomCode() : null,
                session.getStatus(),
                roomMode,
                false,
                Boolean.TRUE.equals(session.getAllowQuestionNavigation()),
                canExposeQuestions ? session.getActiveQuestionId() : null,
                canExposeQuestions ? session.getEffectivePushedQuestionIds() : List.of(),
                null,
                groupPeers,
                toParticipantDto(participant, false),
                List.of()
        );
    }

    @Transactional
    public InterviewParticipantDTO callParticipant(Long sessionId, Long participantId, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getStatus() == InterviewSessionStatus.DRAFT) {
            throw new BadRequestException("Cannot call candidates while interview session is in DRAFT status");
        }
        if (session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot call candidates on a " + session.getStatus().name().toLowerCase() + " session");
        }

        List<InterviewParticipant> all = participantRepository
                .findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(sessionId);

        InterviewParticipant target = all.stream()
                .filter(p -> Objects.equals(p.getId(), participantId))
                .findFirst()
                .orElseThrow(() -> new ResourceNotFoundException("Participant not found in this interview session"));

        if (target.getStatus() == InterviewParticipantStatus.COMPLETED
                || target.getStatus() == InterviewParticipantStatus.CANCELLED) {
            throw new BadRequestException("Cannot call a candidate whose interview status is " + target.getStatus().name());
        }

        if (session.getEffectiveRoomMode() == InterviewRoomMode.ONE_TO_ONE) {
            boolean anotherBusy = all.stream()
                    .filter(p -> !Objects.equals(p.getId(), participantId))
                    .anyMatch(p -> p.getStatus() == InterviewParticipantStatus.CALLED
                            || p.getStatus() == InterviewParticipantStatus.IN_INTERVIEW);

            if (anotherBusy) {
                throw new BadRequestException("Another candidate is already in an active 1-1 call. Complete the current call first.");
            }
        }

        if (session.getStatus() == InterviewSessionStatus.WAITING
                || session.getStatus() == InterviewSessionStatus.SCHEDULED) {
            session.setStatus(InterviewSessionStatus.IN_PROGRESS);
            sessionRepository.save(session);
        }

        if (target.getStatus() == InterviewParticipantStatus.WAITING
                || target.getStatus() == InterviewParticipantStatus.SKIPPED
                || target.getStatus() == InterviewParticipantStatus.CALLED) {
            Instant now = Instant.now();
            target.setStatus(InterviewParticipantStatus.IN_INTERVIEW);
            if (target.getCalledAt() == null) {
                target.setCalledAt(now);
            }
            if (target.getStartedAt() == null) {
                target.setStartedAt(now);
            }
            target = participantRepository.save(target);
        }

        return toParticipantDto(target, true);
    }

    @Transactional
    public List<InterviewParticipantDTO> callAllWaitingParticipants(Long sessionId, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getEffectiveRoomMode() != InterviewRoomMode.GROUP) {
            throw new BadRequestException("Call all waiting candidates is only allowed in GROUP room mode");
        }
        if (session.getStatus() == InterviewSessionStatus.DRAFT
                || session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new BadRequestException("Cannot call candidates on a " + session.getStatus().name().toLowerCase() + " session");
        }

        if (session.getStatus() == InterviewSessionStatus.WAITING
                || session.getStatus() == InterviewSessionStatus.SCHEDULED) {
            session.setStatus(InterviewSessionStatus.IN_PROGRESS);
            sessionRepository.save(session);
        }

        List<InterviewParticipant> all = participantRepository
                .findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(sessionId);
        Instant now = Instant.now();
        List<InterviewParticipantDTO> updated = new ArrayList<>();

        for (InterviewParticipant p : all) {
            if (p.getStatus() == InterviewParticipantStatus.WAITING
                    || p.getStatus() == InterviewParticipantStatus.SKIPPED
                    || p.getStatus() == InterviewParticipantStatus.CALLED) {
                p.setStatus(InterviewParticipantStatus.IN_INTERVIEW);
                if (p.getCalledAt() == null) {
                    p.setCalledAt(now);
                }
                if (p.getStartedAt() == null) {
                    p.setStartedAt(now);
                }
                p = participantRepository.save(p);
            }
            if (p.getStatus() == InterviewParticipantStatus.CALLED
                    || p.getStatus() == InterviewParticipantStatus.IN_INTERVIEW) {
                updated.add(toParticipantDto(p, true));
            }
        }
        return updated;
    }

    @Transactional
    public InterviewParticipantDTO enterCall(Long sessionId, UserPrincipal principal) {
        User student = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);

        if (session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED
                || session.getStatus() == InterviewSessionStatus.DRAFT) {
            throw new BadRequestException("This interview session is not available for live calls");
        }

        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, student.getId())
                .orElseThrow(() -> new AccessDeniedException("You are not a participant in this interview session"));

        if (participant.getStatus() != InterviewParticipantStatus.CALLED
                && participant.getStatus() != InterviewParticipantStatus.IN_INTERVIEW) {
            throw new BadRequestException("Please wait for the teacher to call you before joining the live call");
        }

        if (session.getStatus() == InterviewSessionStatus.WAITING
                || session.getStatus() == InterviewSessionStatus.SCHEDULED) {
            session.setStatus(InterviewSessionStatus.IN_PROGRESS);
            sessionRepository.save(session);
        }

        if (participant.getStatus() == InterviewParticipantStatus.CALLED) {
            participant.setStatus(InterviewParticipantStatus.IN_INTERVIEW);
            if (participant.getStartedAt() == null) {
                participant.setStartedAt(Instant.now());
            }
            participant = participantRepository.save(participant);
        }

        return toParticipantDto(participant, false);
    }

    @Transactional
    public InterviewParticipantDTO leaveCall(Long sessionId, UserPrincipal principal) {
        User student = requireAuthenticatedUser(principal);
        requireActiveSession(sessionId);

        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, student.getId())
                .orElseThrow(() -> new AccessDeniedException("You are not a participant in this interview session"));

        if (participant.getStatus() == InterviewParticipantStatus.CALLED
                || participant.getStatus() == InterviewParticipantStatus.IN_INTERVIEW) {
            participant.setStatus(InterviewParticipantStatus.WAITING);
            participant = participantRepository.save(participant);
            signalingHandler.notifyCallEnded(sessionId, participant.getId(), "STUDENT_LEFT_CALL");
            groupSignalingHandler.notifyParticipantCallEnded(sessionId, participant.getId(), "STUDENT_LEFT_CALL");
        }

        return toParticipantDto(participant, false);
    }

    @Transactional
    public InterviewParticipantDTO completeParticipant(Long sessionId, Long participantId, UserPrincipal principal) {
        requireManageableSession(sessionId, principal);

        InterviewParticipant participant = participantRepository
                .findByIdAndSession_IdAndIsActiveTrue(participantId, sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Participant not found in this interview session"));

        if (participant.getStatus() == InterviewParticipantStatus.CANCELLED) {
            throw new BadRequestException("Cannot complete a cancelled participant");
        }

        if (participant.getStatus() != InterviewParticipantStatus.COMPLETED) {
            participant.setStatus(InterviewParticipantStatus.COMPLETED);
            participant.setCompletedAt(Instant.now());
            participant = participantRepository.save(participant);
        }

        signalingHandler.notifyCallEnded(sessionId, participantId, "COMPLETED");
        groupSignalingHandler.notifyParticipantCallEnded(sessionId, participantId, "COMPLETED");
        return toParticipantDto(participant, true);
    }

    @Transactional
    public InterviewRoomStateDTO endSession(Long sessionId, UserPrincipal principal) {
        InterviewSession session = requireManageableSession(sessionId, principal);

        if (session.getStatus() == InterviewSessionStatus.CANCELLED) {
            throw new BadRequestException("Cannot end a cancelled interview session");
        }

        List<InterviewParticipant> all = participantRepository
                .findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(sessionId);
        Instant now = Instant.now();

        for (InterviewParticipant p : all) {
            if (p.getStatus() == InterviewParticipantStatus.CALLED
                    || p.getStatus() == InterviewParticipantStatus.IN_INTERVIEW) {
                p.setStatus(InterviewParticipantStatus.COMPLETED);
                p.setCompletedAt(now);
                participantRepository.save(p);
                signalingHandler.notifyCallEnded(sessionId, p.getId(), "SESSION_ENDED");
            }
        }
        groupSignalingHandler.notifySessionEnded(sessionId, "SESSION_ENDED");

        if (session.getStatus() != InterviewSessionStatus.COMPLETED) {
            session.setStatus(InterviewSessionStatus.COMPLETED);
            sessionRepository.save(session);
        }

        return getRoomState(sessionId, principal);
    }

    private InterviewParticipantDTO toParticipantDto(InterviewParticipant entity, boolean includeEmail) {
        User student = entity.getStudent();
        return new InterviewParticipantDTO(
                entity.getId(),
                entity.getSession().getId(),
                student != null ? student.getId() : null,
                student != null ? student.getFullName() : "Unknown",
                includeEmail && student != null ? student.getEmail() : null,
                entity.getStatus(),
                entity.getQueueOrder(),
                entity.getJoinedAt(),
                entity.getCalledAt(),
                entity.getStartedAt(),
                entity.getCompletedAt()
        );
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
}
