package com.example.starter_project_2025.system.exam.interview.signaling;

import com.example.starter_project_2025.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/interviews")
@RequiredArgsConstructor
public class LiveInterviewGroupSignalingTicketController {

    private final LiveInterviewGroupSignalingTicketService ticketService;

    @PostMapping("/{sessionId}/group-signaling-ticket")
    @PreAuthorize("isAuthenticated()")
    public TicketResponse createGroupTicket(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return new TicketResponse(ticketService.issue(principal, sessionId));
    }

    public record TicketResponse(String ticket) {
    }
}
