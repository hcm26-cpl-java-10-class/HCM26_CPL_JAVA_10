package com.example.starter_project_2025.system.exam.interview.signaling;

import com.example.starter_project_2025.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/interviews")
@RequiredArgsConstructor
public class LiveInterviewSignalingTicketController {

    private final LiveInterviewSignalingTicketService ticketService;

    @PostMapping("/{sessionId}/participants/{participantId}/signaling-ticket")
    @PreAuthorize("isAuthenticated()")
    public TicketResponse createTicket(
            @PathVariable Long sessionId,
            @PathVariable Long participantId,
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestBody TicketRequest request
    ) {
        String role = request != null ? request.role() : null;
        return new TicketResponse(
                ticketService.issue(principal, sessionId, participantId, role)
        );
    }

    public record TicketRequest(String role) {
    }

    public record TicketResponse(String ticket) {
    }
}
