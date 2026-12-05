package com.example.starter_project_2025.system.interview.controller;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewCreateRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewAnswerRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewBulkPublishRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewAnalysisDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewInvitationCreateRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewQuestionOptionDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewRecipientPageDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewReviewerPageDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewConsentRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewScorecardDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewScorecardRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewSubmitRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewTranscriptPreviewDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationResultDTO;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.PutMapping;
import java.util.List;

@RestController
@RequestMapping("/api/interviews/recorded")
@RequiredArgsConstructor
public class RecordedInterviewController {

    private final RecordedInterviewService service;

    @GetMapping
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public List<RecordedInterviewDTO> list(
            @RequestParam(defaultValue = "false") boolean archived,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.list(principal, archived);
    }

    @GetMapping("/recipients")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public RecordedInterviewRecipientPageDTO recipients(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.recipientOptions(search, page, size, principal);
    }

    @GetMapping("/reviewers")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public RecordedInterviewReviewerPageDTO reviewers(
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.reviewerOptions(search, page, size, principal);
    }

    @PostMapping
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public List<RecordedInterviewDTO> create(
            @Valid @RequestBody RecordedInterviewCreateRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.createInvitations(request, principal);
    }

    @GetMapping("/question-library")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public List<RecordedInterviewQuestionOptionDTO> questionLibrary(
            @RequestParam(required = false) String search,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.searchQuestionLibrary(search, principal);
    }

    @PostMapping("/invitations")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public List<RecordedInterviewDTO> createQuestionInvitations(
            @Valid @RequestBody RecordedInterviewInvitationCreateRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.createQuestionInvitations(request, principal);
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void cancel(@PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        service.cancelInvitation(id, principal);
    }

    @PostMapping("/{id}/archive")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void archive(@PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        service.archiveInvitation(id, principal);
    }

    @PostMapping("/{id}/restore")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void restore(@PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        service.restoreArchivedInvitation(id, principal);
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
            @PathVariable Long id,
            @Valid @RequestBody RecordedInterviewConsentRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        if (!request.recordingConsent()) {
            throw new com.example.starter_project_2025.exception.BadRequestException(
                    "Recording consent is required before starting.");
        }
        return service.consentMine(id, principal, request.aiProcessingConsent());
    }

    @PutMapping("/mine/{id}/answers")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public RecordedInterviewAnswerRequest saveMineAnswer(
            @PathVariable Long id,
            @Valid @RequestBody RecordedInterviewAnswerRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.saveAnswerMine(id, request, principal);
    }

    @PostMapping("/mine/{id}/violations")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public RecordedInterviewViolationResultDTO recordMineViolation(
            @PathVariable Long id,
            @Valid @RequestBody RecordedInterviewViolationRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.recordViolationMine(id, request, principal);
    }

    @PostMapping("/mine/{id}/transcript-preview")
    @PreAuthorize("hasAuthority('INTERVIEW_READ')")
    public RecordedInterviewTranscriptPreviewDTO previewMyTranscript(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.previewTranscriptMine(id, principal);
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
            @PathVariable Long id,
            @Valid @RequestBody(required = false) RecordedInterviewSubmitRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.submitMine(id, principal, request == null ? 0 : request.focusViolationCount(),
                request != null && request.terminatedForViolation());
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

    @org.springframework.web.bind.annotation.DeleteMapping("/{id}/video")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void deleteVideo(@PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        service.deleteSubmittedVideo(id, principal);
    }

    @GetMapping("/{id}/scorecard")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public RecordedInterviewScorecardDTO scorecard(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return service.getScorecard(id, principal);
    }

    @GetMapping("/{id}/analysis")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public RecordedInterviewAnalysisDTO analysis(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return service.getAnalysis(id, principal);
    }

    @PostMapping("/{id}/analyze")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    @org.springframework.web.bind.annotation.ResponseStatus(org.springframework.http.HttpStatus.ACCEPTED)
    public RecordedInterviewDTO analyze(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return service.analyze(id, principal);
    }

    @PutMapping("/{id}/scorecard")
    @PreAuthorize("hasAuthority('INTERVIEW_SCORE') or hasAuthority('INTERVIEW_MANAGE')")
    public RecordedInterviewScorecardDTO saveScorecard(
            @PathVariable Long id,
            @Valid @RequestBody RecordedInterviewScorecardRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.saveScorecard(id, request, principal);
    }

    @PostMapping("/{id}/scorecard/reopen")
    @PreAuthorize("hasAuthority('INTERVIEW_MANAGE')")
    public RecordedInterviewScorecardDTO reopenScorecard(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return service.reopenScorecard(id, principal);
    }

    @PostMapping("/publish-batch")
    @PreAuthorize("hasAuthority('INTERVIEW_PUBLISH') or hasAuthority('INTERVIEW_MANAGE')")
    public List<RecordedInterviewScorecardDTO> publishBatch(
            @Valid @RequestBody RecordedInterviewBulkPublishRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return service.publishScorecards(request.invitationIds(), principal);
    }

    @PostMapping("/{id}/publish")
    @PreAuthorize("hasAuthority('INTERVIEW_PUBLISH') or hasAuthority('INTERVIEW_MANAGE')")
    public RecordedInterviewScorecardDTO publishScorecard(
            @PathVariable Long id, @AuthenticationPrincipal UserPrincipal principal) {
        return service.publishScorecard(id, principal);
    }
}
