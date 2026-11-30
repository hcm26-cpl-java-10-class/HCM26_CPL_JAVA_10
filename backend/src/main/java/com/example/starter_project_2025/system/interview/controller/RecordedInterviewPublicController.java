package com.example.starter_project_2025.system.interview.controller;

import com.example.starter_project_2025.system.interview.dto.RecordedInterviewPublicDTO;
import com.example.starter_project_2025.system.interview.service.RecordedInterviewService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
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
    public RecordedInterviewPublicDTO consent(@PathVariable String token) {
        return service.consent(token);
    }

    @PostMapping(value = "/{token}/chunks/{chunkIndex}", consumes = "multipart/form-data")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void chunk(
            @PathVariable String token,
            @PathVariable int chunkIndex,
            @RequestPart("file") MultipartFile file) {
        service.appendChunk(token, chunkIndex, file);
    }

    @PostMapping("/{token}/submit")
    public RecordedInterviewPublicDTO submit(@PathVariable String token) {
        return service.submit(token);
    }
}
