package com.example.starter_project_2025.system.exam.interview.controller;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.interview.dto.*;
import com.example.starter_project_2025.system.exam.interview.service.InterviewInvitationService;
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
@Tag(name = "Live Interview Invitations", description = "Dedicated invitation APIs for live interview sessions")
@RequiredArgsConstructor
public class InterviewInvitationController {

    private final InterviewInvitationService invitationService;

    @GetMapping("/{sessionId}/invitations")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "List invitations for a live interview session")
    public ResponseEntity<List<InterviewInvitationDTO>> listSessionInvitations(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.listSessionInvitations(sessionId, principal));
    }

    @PostMapping("/{sessionId}/invitations/emails")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER') and hasAuthority('INVITATION_CREATE')")
    @Operation(summary = "Invite multiple registered students by email")
    public ResponseEntity<InterviewBatchInviteResponseDTO> inviteByEmails(
            @PathVariable Long sessionId,
            @Valid @RequestBody InterviewInviteEmailsRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.inviteByEmails(sessionId, request, principal));
    }

    @PostMapping("/{sessionId}/invitations/users")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER') and hasAuthority('INVITATION_CREATE')")
    @Operation(summary = "Invite multiple selected active students")
    public ResponseEntity<InterviewBatchInviteResponseDTO> inviteByUsers(
            @PathVariable Long sessionId,
            @Valid @RequestBody InterviewInviteUsersRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.inviteByUsers(sessionId, request, principal));
    }

    @PostMapping("/{sessionId}/invitations/by-course")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER') and hasAuthority('INVITATION_CREATE') and hasAuthority('COURSE_READ')")
    @Operation(summary = "Invite active students enrolled in a course")
    public ResponseEntity<InterviewBatchInviteResponseDTO> inviteByCourse(
            @PathVariable Long sessionId,
            @Valid @RequestBody InterviewInviteGroupRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.inviteByCourse(sessionId, request, principal));
    }

    @PostMapping("/{sessionId}/invitations/by-department")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER') and hasAuthority('INVITATION_CREATE') and hasAuthority('DEPARTMENT_READ')")
    @Operation(summary = "Invite active students belonging to a department")
    public ResponseEntity<InterviewBatchInviteResponseDTO> inviteByDepartment(
            @PathVariable Long sessionId,
            @Valid @RequestBody InterviewInviteGroupRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.inviteByDepartment(sessionId, request, principal));
    }

    @PatchMapping("/invitations/{invitationId}/revoke")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Revoke an interview invitation")
    public ResponseEntity<InterviewInvitationDTO> revokeInvitation(
            @PathVariable Long invitationId,
            @RequestParam(required = false) String reason,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.revokeInvitation(invitationId, reason, principal));
    }

    @PostMapping("/invitations/{invitationId}/resend")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Resend an active PENDING or ACCEPTED interview invitation")
    public ResponseEntity<InterviewInvitationDTO> resendInvitation(
            @PathVariable Long invitationId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.resendInvitation(invitationId, principal));
    }

    @GetMapping("/invitations/my")
    @PreAuthorize("hasAuthority('EXAM_TAKE') or hasAuthority('INVITATION_READ')")
    @Operation(summary = "List live interview invitations for the current student")
    public ResponseEntity<List<InterviewInvitationDTO>> listMyInvitations(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.listMyInvitations(principal));
    }

    @PatchMapping("/invitations/{invitationId}/accept")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Accept a live interview invitation (does not create a participant until joining)")
    public ResponseEntity<InterviewInvitationDTO> acceptInvitation(
            @PathVariable Long invitationId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.acceptInvitation(invitationId, principal));
    }

    @PatchMapping("/invitations/{invitationId}/reject")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Reject a pending live interview invitation")
    public ResponseEntity<InterviewInvitationDTO> rejectInvitation(
            @PathVariable Long invitationId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(invitationService.rejectInvitation(invitationId, principal));
    }
}
