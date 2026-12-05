package com.example.starter_project_2025.system.interview.controller;

import com.example.starter_project_2025.system.interview.dto.RecordedInterviewPublicDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewConsentRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewAnswerRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewSubmitRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationRequest;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewViolationResultDTO;
import com.example.starter_project_2025.system.interview.dto.RecordedInterviewTranscriptPreviewDTO;
import com.example.starter_project_2025.system.interview.service.RecordedInterviewService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.ResponseStatus;

@RestController
@RequestMapping("/api/public/interviews/recorded")
@RequiredArgsConstructor
public class RecordedInterviewPublicController {

    private final RecordedInterviewService service;

    @GetMapping("/{token}")
    public RecordedInterviewPublicDTO get(@PathVariable String token) {
        return service.getPublicInterview(token);
    }

    @PostMapping("/{token}/consent")
    public RecordedInterviewPublicDTO consent(
            @PathVariable String token,
            @Valid @RequestBody RecordedInterviewConsentRequest request) {
        if (!request.recordingConsent()) {
            throw new com.example.starter_project_2025.exception.BadRequestException(
                    "Recording consent is required before starting.");
        }
        return service.consent(token, request.aiProcessingConsent());
    }

    @PostMapping("/{token}/transcript-preview")
    public RecordedInterviewTranscriptPreviewDTO previewTranscript(@PathVariable String token) {
        return service.previewTranscript(token);
    }

    @PostMapping(value = "/{token}/chunks/{chunkIndex}", consumes = "multipart/form-data")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void chunk(
            @PathVariable String token,
            @PathVariable int chunkIndex,
            @RequestPart("file") MultipartFile file) {
        service.appendChunk(token, chunkIndex, file);
    }

    @org.springframework.web.bind.annotation.PutMapping("/{token}/answers")
    public RecordedInterviewAnswerRequest saveAnswer(
            @PathVariable String token, @Valid @RequestBody RecordedInterviewAnswerRequest request) {
        return service.saveAnswer(token, request);
    }

    @PostMapping("/{token}/violations")
    public RecordedInterviewViolationResultDTO recordViolation(
            @PathVariable String token, @Valid @RequestBody RecordedInterviewViolationRequest request) {
        return service.recordViolation(token, request);
    }

    @PostMapping("/{token}/submit")
    public RecordedInterviewPublicDTO submit(
            @PathVariable String token,
            @Valid @RequestBody(required = false) RecordedInterviewSubmitRequest request) {
        return service.submit(token, request == null ? 0 : request.focusViolationCount(),
                request != null && request.terminatedForViolation());
    }
}
