package com.example.starter_project_2025.system.exam.interview.controller;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.interview.dto.*;
import com.example.starter_project_2025.system.exam.interview.service.InterviewSessionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/interviews")
@Tag(name = "Live Interviews", description = "Standalone live interview sessions and room access APIs")
@RequiredArgsConstructor
public class InterviewSessionController {

    private final InterviewSessionService sessionService;

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER') and (hasAuthority('EXAM_CREATE') or hasAuthority('EXAM_UPDATE'))")
    @Operation(summary = "Create a new standalone live interview session")
    public ResponseEntity<InterviewSessionDTO> createSession(
            @Valid @RequestBody CreateInterviewSessionRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.createSession(request, principal));
    }

    @GetMapping("/teaching")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "List live interview sessions owned by the teacher (or all for admin)")
    public ResponseEntity<List<InterviewSessionSummaryDTO>> listTeachingSessions(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.listTeachingSessions(principal));
    }

    @GetMapping("/student")
    @PreAuthorize("hasAuthority('EXAM_TAKE') or hasAuthority('INVITATION_READ')")
    @Operation(summary = "List live interview sessions the current student is invited to or participating in")
    public ResponseEntity<List<InterviewSessionSummaryDTO>> listStudentSessions(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.listStudentSessions(principal));
    }

    @GetMapping("/resolve")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Resolve an interview room code or join link and check access eligibility")
    public ResponseEntity<InterviewJoinResolveDTO> resolveByCode(
            @RequestParam String code,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.resolveByCode(code, principal));
    }

    @PostMapping("/join")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Join an interview waiting room using a validated room code")
    public ResponseEntity<InterviewJoinResponseDTO> joinByCode(
            @Valid @RequestBody JoinInterviewByCodeRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.joinByCode(request.roomCode(), principal));
    }

    @GetMapping("/{sessionId}")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Get details of an interview session (authorized owner or invited participant)")
    public ResponseEntity<InterviewSessionDTO> getSessionDetail(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.getSessionDetail(sessionId, principal));
    }

    @PutMapping("/{sessionId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Update an existing interview session")
    public ResponseEntity<InterviewSessionDTO> updateSession(
            @PathVariable Long sessionId,
            @Valid @RequestBody UpdateInterviewSessionRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.updateSession(sessionId, request, principal));
    }

    @PostMapping("/{sessionId}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Cancel an interview session")
    public ResponseEntity<InterviewSessionDTO> cancelSession(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.cancelSession(sessionId, principal));
    }

    @PostMapping("/{sessionId}/archive")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Archive an interview session")
    public ResponseEntity<InterviewSessionDTO> archiveSession(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.setArchived(sessionId, true, principal));
    }

    @PostMapping("/{sessionId}/unarchive")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Restore an archived interview session to active list")
    public ResponseEntity<InterviewSessionDTO> unarchiveSession(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.setArchived(sessionId, false, principal));
    }

    @DeleteMapping("/{sessionId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Soft-delete an interview session")
    public ResponseEntity<Void> deleteSession(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        sessionService.deleteSession(sessionId, principal);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{sessionId}/leave")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Leave an interview session cleanly")
    public ResponseEntity<Void> leaveSession(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        sessionService.leaveSession(sessionId, principal);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{sessionId}/my-participation")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Restore the current student's existing participant state for a joined interview session")
    public ResponseEntity<InterviewJoinResponseDTO> getMyParticipation(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(sessionService.getMyParticipation(sessionId, principal));
    }
}
