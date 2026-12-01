package com.example.starter_project_2025.system.exam.interview.signaling;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewParticipant;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewParticipantRepository;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewParticipantStatus;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSession;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionRepository;
import com.example.starter_project_2025.system.exam.interview.domain.InterviewSessionStatus;
import com.example.starter_project_2025.system.rbac.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class LiveInterviewSignalingTicketService {

    private static final long TICKET_TTL_SECONDS = 30;

    private final InterviewSessionRepository sessionRepository;
    private final InterviewParticipantRepository participantRepository;
    private final ExamAccessGuard examAccessGuard;

    private final ConcurrentHashMap<String, LiveInterviewSignalingTicket> tickets =
            new ConcurrentHashMap<>();

    @Transactional(readOnly = true)
    public String issue(
            UserPrincipal principal,
            Long sessionId,
            Long participantId,
            String requestedRole
    ) {
        if (principal == null || principal.getUser() == null
                || !Boolean.TRUE.equals(principal.getUser().getIsActive())
                || sessionId == null || participantId == null) {
            throw new AccessDeniedException("Not authorized for live interview signaling");
        }

        InterviewSession session = sessionRepository.findByIdAndIsActiveTrue(sessionId)
                .orElseThrow(() -> new AccessDeniedException("Interview session not found"));

        if (session.getStatus() == InterviewSessionStatus.DRAFT
                || session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new AccessDeniedException("Interview session is not active for live calls");
        }

        InterviewParticipant participant = participantRepository
                .findByIdAndSession_IdAndIsActiveTrue(participantId, sessionId)
                .orElseThrow(() -> new AccessDeniedException("Interview participant not found"));

        if (participant.getStatus() != InterviewParticipantStatus.CALLED
                && participant.getStatus() != InterviewParticipantStatus.IN_INTERVIEW) {
            throw new AccessDeniedException("Participant is not currently in a 1-1 live interview call");
        }

        String role = requestedRole == null ? "" : requestedRole.trim().toUpperCase(Locale.ROOT);
        User user = principal.getUser();
        Long userId = user.getId();

        if ("STUDENT".equals(role)) {
            if (participant.getStudent() == null || !Objects.equals(participant.getStudent().getId(), userId)) {
                throw new AccessDeniedException("Student does not own this interview participation");
            }
        } else if ("TEACHER".equals(role)) {
            boolean hasManagerRole = user.getRoles() != null && user.getRoles().stream()
                    .anyMatch(r -> "ADMIN".equals(r.getName()) || "TEACHER".equals(r.getName()));
            boolean isAdmin = examAccessGuard.isAdmin(principal);
            boolean isOwner = session.getOwner() != null && Objects.equals(session.getOwner().getId(), userId);
            if (!hasManagerRole || (!isAdmin && !isOwner)) {
                throw new AccessDeniedException("Only the session owner or an admin can join as teacher");
            }
        } else {
            throw new AccessDeniedException("Invalid live interview signaling role");
        }

        tickets.entrySet().removeIf(entry -> entry.getValue().expiresAt().isBefore(Instant.now()));

        String token = UUID.randomUUID().toString();
        tickets.put(
                token,
                new LiveInterviewSignalingTicket(
                        sessionId,
                        participantId,
                        role,
                        userId,
                        Instant.now().plusSeconds(TICKET_TTL_SECONDS)
                )
        );
        return token;
    }

    public Optional<LiveInterviewSignalingTicket> consume(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        LiveInterviewSignalingTicket ticket = tickets.remove(token);
        if (ticket == null || ticket.expiresAt().isBefore(Instant.now())) {
            return Optional.empty();
        }
        return Optional.of(ticket);
    }

    public record LiveInterviewSignalingTicket(
            Long sessionId,
            Long participantId,
            String role,
            Long userId,
            Instant expiresAt
    ) {
    }
}
