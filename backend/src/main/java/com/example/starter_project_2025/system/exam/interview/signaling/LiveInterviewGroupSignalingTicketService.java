package com.example.starter_project_2025.system.exam.interview.signaling;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.rbac.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class LiveInterviewGroupSignalingTicketService {

    private static final long TICKET_TTL_SECONDS = 30;

    private final InterviewSessionRepository sessionRepository;
    private final InterviewParticipantRepository participantRepository;
    private final ExamAccessGuard examAccessGuard;

    private final ConcurrentHashMap<String, GroupSignalingTicket> tickets =
            new ConcurrentHashMap<>();

    @Transactional(readOnly = true)
    public String issue(UserPrincipal principal, Long sessionId) {
        if (principal == null || principal.getUser() == null
                || !Boolean.TRUE.equals(principal.getUser().getIsActive())
                || sessionId == null) {
            throw new AccessDeniedException("Not authorized for group interview signaling");
        }

        InterviewSession session = sessionRepository.findByIdAndIsActiveTrue(sessionId)
                .orElseThrow(() -> new AccessDeniedException("Interview session not found"));

        if (session.getEffectiveRoomMode() != InterviewRoomMode.GROUP) {
            throw new AccessDeniedException("Group signaling is only available for GROUP interview sessions");
        }

        if (session.getStatus() == InterviewSessionStatus.DRAFT
                || session.getStatus() == InterviewSessionStatus.CANCELLED
                || session.getStatus() == InterviewSessionStatus.COMPLETED) {
            throw new AccessDeniedException("Interview session is not active for live calls");
        }

        User user = principal.getUser();
        Long userId = user.getId();
        boolean hasManagerRole = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(r -> "ADMIN".equals(r.getName()) || "TEACHER".equals(r.getName()));
        boolean isOwnerOrAdmin = hasManagerRole && (examAccessGuard.isAdmin(principal)
                || (session.getOwner() != null && Objects.equals(session.getOwner().getId(), userId)));

        String role;
        Long participantId = null;
        String peerKey;

        if (isOwnerOrAdmin) {
            role = "TEACHER";
            peerKey = "TEACHER:" + userId;
        } else {
            InterviewParticipant participant = participantRepository
                    .findBySession_IdAndStudent_IdAndIsActiveTrue(sessionId, userId)
                    .orElseThrow(() -> new AccessDeniedException("You are not a participant in this interview session"));

            if (participant.getStatus() != InterviewParticipantStatus.CALLED
                    && participant.getStatus() != InterviewParticipantStatus.IN_INTERVIEW) {
                throw new AccessDeniedException("Participant has not been admitted to the group live call");
            }
            role = "STUDENT";
            participantId = participant.getId();
            peerKey = "STUDENT:" + participant.getId();
        }

        tickets.entrySet().removeIf(entry -> entry.getValue().expiresAt().isBefore(Instant.now()));

        String token = UUID.randomUUID().toString();
        tickets.put(
                token,
                new GroupSignalingTicket(
                        sessionId,
                        peerKey,
                        role,
                        userId,
                        participantId,
                        user.getFullName(),
                        Instant.now().plusSeconds(TICKET_TTL_SECONDS)
                )
        );
        return token;
    }

    public Optional<GroupSignalingTicket> consume(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        GroupSignalingTicket ticket = tickets.remove(token);
        if (ticket == null || ticket.expiresAt().isBefore(Instant.now())) {
            return Optional.empty();
        }
        return Optional.of(ticket);
    }

    public record GroupSignalingTicket(
            Long sessionId,
            String peerKey,
            String role,
            Long userId,
            Long participantId,
            String displayName,
            Instant expiresAt
    ) {
    }
}
