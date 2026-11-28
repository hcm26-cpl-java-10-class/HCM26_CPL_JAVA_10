package com.example.starter_project_2025.system.interview.controller;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewCreateRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewDTO;
import com.example.starter_project_2025.system.interview.dto.InterviewUserOptionDTO;
import com.example.starter_project_2025.system.interview.service.RecordedInterviewService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/interviews/recorded")
@RequiredArgsConstructor
public class RecordedInterviewController {

    private final RecordedInterviewService service;

    @GetMapping
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public List<RecordedInterviewDTO> list(@AuthenticationPrincipal UserPrincipal principal) {
        return service.list(principal);
    }

    @GetMapping("/recipients")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public List<InterviewUserOptionDTO> recipients(@AuthenticationPrincipal UserPrincipal principal) {
        return service.recipientOptions(principal);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public List<RecordedInterviewDTO> create(
            @Valid @RequestBody RecordedInterviewCreateRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.createInvitations(request, principal);
    }

    @GetMapping("/mine")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public List<RecordedInterviewDTO> mine(@AuthenticationPrincipal UserPrincipal principal) {
        return service.mine(principal);
    }

    @GetMapping("/mine/{id}")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public com.example.starter_project_2025.system.interview.dto.RecordedInterviewPublicDTO getMine(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return service.getMine(id, principal);
    }

    @PostMapping("/mine/{id}/consent")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public com.example.starter_project_2025.system.interview.dto.RecordedInterviewPublicDTO consentMine(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return service.consentMine(id, principal);
    }

    @PostMapping(value = "/mine/{id}/chunks/{chunkIndex}", consumes = "multipart/form-data")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void mineChunk(@PathVariable Long id, @PathVariable int chunkIndex,
                          @RequestPart("file") MultipartFile file,
                          @AuthenticationPrincipal UserPrincipal principal) {
        service.appendMineChunk(id, chunkIndex, file, principal);
    }

    @PostMapping("/mine/{id}/submit")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public com.example.starter_project_2025.system.interview.dto.RecordedInterviewPublicDTO submitMine(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return service.submitMine(id, principal);
    }

    @GetMapping("/{id}/video")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public ResponseEntity<Resource> video(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("video/webm"))
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"interview-" + id + ".webm\"")
                .header(HttpHeaders.CACHE_CONTROL, "private, no-store")
                .body(service.video(id, principal));
    }
}
