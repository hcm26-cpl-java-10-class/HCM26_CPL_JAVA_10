package com.example.starter_project_2025.system.exam.interview.service;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.core.service.ExamAccessGuard;
import com.example.starter_project_2025.system.exam.interview.domain.*;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewRoomMessageDTO;
import com.example.starter_project_2025.system.rbac.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class LiveInterviewMessageService {

    private final InterviewSessionRepository sessionRepository;
    private final InterviewParticipantRepository participantRepository;
    private final InterviewRoomMessageRepository messageRepository;
    private final ExamAccessGuard examAccessGuard;

    @Transactional(readOnly = true)
    public List<InterviewRoomMessageDTO> listMessages(Long sessionId, UserPrincipal principal) {
        User currentUser = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);
        requireRoomAccess(session, currentUser, principal);

        return messageRepository
                .findAllBySession_IdAndIsActiveTrueOrderBySentAtAscIdAsc(sessionId)
                .stream()
                .map(msg -> toDto(msg, currentUser.getId()))
                .toList();
    }

    @Transactional
    public InterviewRoomMessageDTO sendMessage(Long sessionId, String rawText, UserPrincipal principal) {
        User currentUser = requireAuthenticatedUser(principal);
        InterviewSession session = requireActiveSession(sessionId);
        String senderRole = requireRoomAccess(session, currentUser, principal);

        if (session.getStatus() == InterviewSessionStatus.COMPLETED
                || session.getStatus() == InterviewSessionStatus.CANCELLED) {
            throw new BadRequestException("Cannot send messages after the interview session has ended");
        }

        String text = rawText == null ? "" : rawText.trim();
        if (text.isEmpty()) {
            throw new BadRequestException("Message cannot be empty");
        }

        InterviewRoomMessage entity = new InterviewRoomMessage();
        entity.setSession(session);
        entity.setSender(currentUser);
        entity.setSenderRole(senderRole);
        entity.setMessageText(text);
        entity.setSentAt(Instant.now());
        entity.setIsActive(true);

        entity = messageRepository.save(entity);
        return toDto(entity, currentUser.getId());
    }

    private String requireRoomAccess(InterviewSession session, User user, UserPrincipal principal) {
        if (canManageSession(session, principal)) {
            return "HOST";
        }
        InterviewParticipant participant = participantRepository
                .findBySession_IdAndStudent_IdAndIsActiveTrue(session.getId(), user.getId())
                .orElseThrow(() -> new AccessDeniedException("You do not have access to messages in this room"));

        if (participant.getStatus() == InterviewParticipantStatus.CANCELLED) {
            throw new AccessDeniedException("Your participation in this interview was cancelled");
        }
        return "PARTICIPANT";
    }

    private InterviewRoomMessageDTO toDto(InterviewRoomMessage msg, Long viewerUserId) {
        User sender = msg.getSender();
        Long senderId = sender != null ? sender.getId() : null;
        String senderName = sender != null ? sender.getFullName() : "";
        return new InterviewRoomMessageDTO(
                msg.getId(),
                msg.getSession() != null ? msg.getSession().getId() : null,
                senderId,
                senderName,
                msg.getSenderRole(),
                senderId != null && Objects.equals(senderId, viewerUserId),
                msg.getMessageText(),
                msg.getSentAt()
        );
    }

    private InterviewSession requireActiveSession(Long sessionId) {
        return sessionRepository.findByIdAndIsActiveTrue(sessionId)
                .orElseThrow(() -> new ResourceNotFoundException("Interview session not found"));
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

    private boolean hasManagerRole(User user) {
        if (user.getRoles() == null) return false;
        return user.getRoles().stream()
                .filter(Objects::nonNull)
                .filter(r -> Boolean.TRUE.equals(r.getIsActive()))
                .anyMatch(r -> "ADMIN".equalsIgnoreCase(r.getName()) || "TEACHER".equalsIgnoreCase(r.getName()));
    }

    private User requireAuthenticatedUser(UserPrincipal principal) {
        if (principal == null || principal.getUser() == null || !Boolean.TRUE.equals(principal.getUser().getIsActive())) {
            throw new AccessDeniedException("Authentication required");
        }
        return principal.getUser();
    }
}
