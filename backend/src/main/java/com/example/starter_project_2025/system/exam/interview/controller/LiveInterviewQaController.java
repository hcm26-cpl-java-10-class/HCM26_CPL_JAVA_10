package com.example.starter_project_2025.system.exam.interview.controller;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.interview.dto.*;
import com.example.starter_project_2025.system.exam.interview.service.LiveInterviewQaService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/interviews")
@Tag(name = "Live Interview Q&A and Evaluation", description = "Question navigation, answer persistence, grading, and teacher feedback APIs")
@RequiredArgsConstructor
public class LiveInterviewQaController {

    private final LiveInterviewQaService qaService;

    @GetMapping("/{sessionId}/questions")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "List snapshot questions configured for an interview session")
    public ResponseEntity<List<InterviewSessionQuestionDTO>> listSessionQuestions(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(qaService.listSessionQuestions(sessionId, principal));
    }

    @PostMapping("/{sessionId}/questions")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Append a live follow-up snapshot question to an interview session")
    public ResponseEntity<InterviewSessionQuestionDTO> addSessionQuestion(
            @PathVariable Long sessionId,
            @Valid @RequestBody InterviewSessionQuestionInput input,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(qaService.addSessionQuestion(sessionId, input, principal));
    }

    @PostMapping("/{sessionId}/active-question")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Push or clear the currently active interview question for candidates")
    public ResponseEntity<Map<String, Long>> setActiveQuestion(
            @PathVariable Long sessionId,
            @RequestBody SetActiveInterviewQuestionRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        Long activeId = qaService.setActiveQuestion(
                sessionId,
                request != null ? request.questionId() : null,
                principal
        );
        return ResponseEntity.ok(activeId != null ? Map.of("activeQuestionId", activeId) : Map.of());
    }

    @PostMapping("/{sessionId}/pushed-questions")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Push one or multiple interview questions (or clear all) for candidates")
    public ResponseEntity<Map<String, Object>> setPushedQuestions(
            @PathVariable Long sessionId,
            @RequestBody(required = false) SetPushedInterviewQuestionsRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        List<Long> pushed = qaService.setPushedQuestions(
                sessionId,
                request != null ? request.questionIds() : List.of(),
                principal
        );
        Long activeId = pushed.isEmpty() ? null : pushed.get(pushed.size() - 1);
        Map<String, Object> body = new java.util.HashMap<>();
        body.put("pushedQuestionIds", pushed);
        body.put("activeQuestionId", activeId);
        return ResponseEntity.ok(body);
    }

    @GetMapping("/{sessionId}/participants/{participantId}/evaluations")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Get candidate answers, scores, and teacher comments for a participant")
    public ResponseEntity<ParticipantEvaluationSummaryDTO> getParticipantEvaluations(
            @PathVariable Long sessionId,
            @PathVariable Long participantId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(qaService.getParticipantEvaluations(sessionId, participantId, principal));
    }

    @PutMapping("/{sessionId}/participants/{participantId}/questions/{questionId}/evaluate")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Score and comment on a participant's interview question and recalculate total 10-point score")
    public ResponseEntity<ParticipantEvaluationSummaryDTO> evaluateQuestion(
            @PathVariable Long sessionId,
            @PathVariable Long participantId,
            @PathVariable Long questionId,
            @Valid @RequestBody EvaluateInterviewQuestionRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(qaService.evaluateQuestion(sessionId, participantId, questionId, request, principal));
    }

    @PutMapping("/{sessionId}/participants/{participantId}/summary-evaluation")
    @PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
    @Operation(summary = "Save overall teacher feedback/comment visible to the candidate")
    public ResponseEntity<ParticipantEvaluationSummaryDTO> saveOverallEvaluation(
            @PathVariable Long sessionId,
            @PathVariable Long participantId,
            @Valid @RequestBody SaveOverallEvaluationRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(qaService.saveOverallEvaluation(sessionId, participantId, request, principal));
    }

    @GetMapping("/{sessionId}/my-qa")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Get current student's visible questions, saved answers, and teacher comments/scores")
    public ResponseEntity<ParticipantEvaluationSummaryDTO> getMyQa(
            @PathVariable Long sessionId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(qaService.getMyQa(sessionId, principal));
    }

    @PutMapping("/{sessionId}/my-answers/{questionId}")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Save or submit current student's answer for an unlocked interview question")
    public ResponseEntity<ParticipantEvaluationSummaryDTO> saveMyAnswer(
            @PathVariable Long sessionId,
            @PathVariable Long questionId,
            @RequestBody SaveInterviewAnswerRequest request,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(qaService.saveMyAnswer(sessionId, questionId, request, principal));
    }
}
