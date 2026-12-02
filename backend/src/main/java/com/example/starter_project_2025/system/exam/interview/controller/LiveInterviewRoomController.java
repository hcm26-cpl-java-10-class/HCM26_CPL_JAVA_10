package com.example.starter_project_2025.system.exam.interview.controller;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewParticipantDTO;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewRoomMessageDTO;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewRoomStateDTO;
import com.example.starter_project_2025.system.exam.interview.dto.SendInterviewRoomMessageRequest;
import com.example.starter_project_2025.system.exam.interview.service.LiveInterviewMessageService;
import com.example.starter_project_2025.system.exam.interview.service.LiveInterviewRoomService;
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
@Tag(name = "Live Interviews", description = "1-1 live interview room lifecycle and participant queue APIs")
@RequiredArgsConstructor
public class LiveInterviewRoomController {

    private final LiveInterviewRoomService roomService;
    private final LiveInterviewMessageService messageService;

    @GetMapping("/{sessionId}/participants")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "List active waiting-queue participants for an interview session")
    public ResponseEntity<List<InterviewParticipantDTO>> listParticipants(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(roomService.listParticipants(sessionId, principal));
    }

    @GetMapping("/{sessionId}/room-state")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Get current 1-1 live interview room state for authorized owner or participant")
    public ResponseEntity<InterviewRoomStateDTO> getRoomState(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(roomService.getRoomState(sessionId, principal));
    }

    @PostMapping("/{sessionId}/participants/{participantId}/call")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Call a waiting candidate into the live interview call")
    public ResponseEntity<InterviewParticipantDTO> callParticipant(
            @PathVariable Long sessionId,
            @PathVariable Long participantId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(roomService.callParticipant(sessionId, participantId, principal));
    }

    @PostMapping("/{sessionId}/participants/call-all")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Call all waiting candidates into a GROUP live interview call")
    public ResponseEntity<List<InterviewParticipantDTO>> callAllWaiting(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(roomService.callAllWaitingParticipants(sessionId, principal));
    }

    @PostMapping("/{sessionId}/participants/{participantId}/complete")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Complete the 1-1 live interview call for a candidate")
    public ResponseEntity<InterviewParticipantDTO> completeParticipant(
            @PathVariable Long sessionId,
            @PathVariable Long participantId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(roomService.completeParticipant(sessionId, participantId, principal));
    }

    @PostMapping("/{sessionId}/end")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "End an entire live interview session")
    public ResponseEntity<InterviewRoomStateDTO> endSession(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(roomService.endSession(sessionId, principal));
    }

    @PostMapping("/{sessionId}/my-participation/enter-call")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Accept an incoming 1-1 call from the teacher and enter IN_INTERVIEW state")
    public ResponseEntity<InterviewParticipantDTO> enterLiveCall(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(roomService.enterCall(sessionId, principal));
    }

    @PostMapping("/{sessionId}/my-participation/leave-call")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Leave the active 1-1 WebRTC call cleanly and return to the waiting queue")
    public ResponseEntity<InterviewParticipantDTO> leaveLiveCall(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(roomService.leaveCall(sessionId, principal));
    }

    @GetMapping("/{sessionId}/messages")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "List in-room messages / comments exchanged between host and participants")
    public ResponseEntity<List<InterviewRoomMessageDTO>> listMessages(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(messageService.listMessages(sessionId, principal));
    }

    @PostMapping("/{sessionId}/messages")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Post an in-room message / comment visible to room participants and host")
    public ResponseEntity<InterviewRoomMessageDTO> sendMessage(
            @PathVariable Long sessionId,
            @Valid @RequestBody SendInterviewRoomMessageRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(messageService.sendMessage(sessionId, request.messageText(), principal));
    }
}
