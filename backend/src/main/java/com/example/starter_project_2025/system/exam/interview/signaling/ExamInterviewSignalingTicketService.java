package com.example.starter_project_2025.system.exam.interview.signaling;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttempt;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttemptRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class ExamInterviewSignalingTicketService {

    private static final long TICKET_TTL_SECONDS = 30;

    private final ExamAttemptRepository attemptRepository;

    private final ConcurrentHashMap<String, InterviewSignalingTicket> tickets =
            new ConcurrentHashMap<>();

    @Transactional(readOnly = true)
    public String issue(
            UserPrincipal principal,
            Long attemptId,
            String requestedRole
    ) {
        if (principal == null || principal.getUser() == null || attemptId == null) {
            throw new AccessDeniedException("Not authorized for exam interview signaling");
        }

        ExamAttempt attempt = attemptRepository.findById(attemptId)
                .filter(a -> Boolean.TRUE.equals(a.getIsActive()))
                .orElseThrow(() -> new AccessDeniedException("Attempt not found"));

        String role = requestedRole == null ? "" : requestedRole.trim().toUpperCase();
        Long userId = principal.getUser().getId();

        boolean isAdmin = principal.getAuthorities().stream()
                .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        boolean canManageExam = principal.getAuthorities().stream()
                .anyMatch(a -> "EXAM_UPDATE".equals(a.getAuthority()));

        if ("STUDENT".equals(role)) {
            if (attempt.getStudent() == null || !userId.equals(attempt.getStudent().getId())) {
                throw new AccessDeniedException("Student does not own this attempt");
            }
        } else if ("INTERVIEWER".equals(role)) {
            if (!isAdmin && !canManageExam) {
                throw new AccessDeniedException("Not authorized to interview this attempt");
            }
        } else {
            throw new AccessDeniedException("Invalid interview signaling role");
        }

        tickets.entrySet().removeIf(
                entry -> entry.getValue().expiresAt().isBefore(Instant.now())
        );

        String token = UUID.randomUUID().toString();
        tickets.put(
                token,
                new InterviewSignalingTicket(
                        attemptId,
                        role,
                        userId,
                        Instant.now().plusSeconds(TICKET_TTL_SECONDS)
                )
        );
        return token;
    }

    public Optional<InterviewSignalingTicket> consume(String token) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        InterviewSignalingTicket ticket = tickets.remove(token);
        if (ticket == null || ticket.expiresAt().isBefore(Instant.now())) {
            return Optional.empty();
        }
        return Optional.of(ticket);
    }

    public record InterviewSignalingTicket(
            Long attemptId,
            String role,
            Long userId,
            Instant expiresAt
    ) {
    }
}
