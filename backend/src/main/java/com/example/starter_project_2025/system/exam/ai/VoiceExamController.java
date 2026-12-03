package com.example.starter_project_2025.system.exam.ai;

import com.example.starter_project_2025.base.crud.dto.OnCreate;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SaveRequest;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SaveResponse;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SuggestRequest;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.SuggestResponse;
import com.example.starter_project_2025.system.exam.ai.VoiceExamDTO.TranscribeResponse;
import jakarta.validation.groups.Default;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/exams/ai-generator/voice")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER') and hasAuthority('EXAM_CREATE') and hasAuthority('EXAM_UPDATE') and hasAuthority('QUESTION_CREATE') and hasAuthority('QUESTION_READ')")
public class VoiceExamController {

    private final VoiceExamService voiceExamService;

    @PostMapping(value = "/transcribe", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<TranscribeResponse> transcribe(@RequestParam("audio") MultipartFile audio) {
        return ResponseEntity.ok(voiceExamService.transcribe(audio));
    }

    @PostMapping("/suggest")
    public ResponseEntity<SuggestResponse> suggest(@RequestBody SuggestRequest request) {
        return ResponseEntity.ok(voiceExamService.suggest(request.transcript()));
    }

    @PostMapping("/save-draft")
    public ResponseEntity<SaveResponse> saveDraft(
            @RequestHeader(value = "X-Idempotency-Key", required = false) String idempotencyKey,
            @Validated({OnCreate.class, Default.class}) @RequestBody SaveRequest request) {
        return ResponseEntity.ok(voiceExamService.saveDraft(idempotencyKey, request));
    }
}
