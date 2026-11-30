package com.example.starter_project_2025.system.exam.interview.controller;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.interview.dto.CreateInterviewQuestionRequest;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewAttemptSummaryDTO;
import com.example.starter_project_2025.system.exam.interview.dto.InterviewQuestionDTO;
import com.example.starter_project_2025.system.exam.interview.dto.StudentInterviewSessionDTO;
import com.example.starter_project_2025.system.exam.interview.dto.UpdateInterviewQuestionRequest;
import com.example.starter_project_2025.system.exam.interview.service.ExamInterviewService;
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
@RequestMapping("/api/exams/{examId}/interview")
@Tag(name = "Exam Interview", description = "Live interview questions and scoring for exam attempts")
@RequiredArgsConstructor
public class ExamInterviewController {

    private final ExamInterviewService interviewService;

    @GetMapping("/attempts")
    @PreAuthorize("hasAuthority('EXAM_UPDATE')")
    @Operation(summary = "List exam attempts available for interview")
    public ResponseEntity<List<InterviewAttemptSummaryDTO>> listAttempts(@PathVariable Long examId) {
        return ResponseEntity.ok(interviewService.listAttempts(examId));
    }

    @GetMapping("/student/current")
    @PreAuthorize("hasAuthority('EXAM_READ') or hasAuthority('EXAM_TAKE')")
    @Operation(summary = "Get current student's interview session and asked questions (without interviewer notes/scores)")
    public ResponseEntity<StudentInterviewSessionDTO> getStudentCurrentInterview(
            @PathVariable Long examId,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(interviewService.getStudentCurrentInterview(examId, principal));
    }

    @GetMapping("/attempts/{attemptId}/questions")
    @PreAuthorize("hasAuthority('EXAM_UPDATE')")
    @Operation(summary = "List live interview questions asked in an attempt")
    public ResponseEntity<List<InterviewQuestionDTO>> listQuestions(
            @PathVariable Long examId,
            @PathVariable Long attemptId
    ) {
        return ResponseEntity.ok(interviewService.listQuestions(examId, attemptId));
    }

    @PostMapping("/attempts/{attemptId}/questions")
    @PreAuthorize("hasAuthority('EXAM_UPDATE')")
    @Operation(summary = "Add a new live interview question (custom or from Question Bank)")
    public ResponseEntity<InterviewQuestionDTO> addQuestion(
            @PathVariable Long examId,
            @PathVariable Long attemptId,
            @Valid @RequestBody CreateInterviewQuestionRequest request
    ) {
        return ResponseEntity.ok(interviewService.addQuestion(examId, attemptId, request));
    }

    @PutMapping("/attempts/{attemptId}/questions/{questionId}")
    @PreAuthorize("hasAuthority('EXAM_UPDATE')")
    @Operation(summary = "Update score, status, or interviewer note for an interview question")
    public ResponseEntity<InterviewQuestionDTO> updateQuestion(
            @PathVariable Long examId,
            @PathVariable Long attemptId,
            @PathVariable Long questionId,
            @Valid @RequestBody UpdateInterviewQuestionRequest request
    ) {
        return ResponseEntity.ok(interviewService.updateQuestion(examId, attemptId, questionId, request));
    }

    @DeleteMapping("/attempts/{attemptId}/questions/{questionId}")
    @PreAuthorize("hasAuthority('EXAM_UPDATE')")
    @Operation(summary = "Remove an interview question from an attempt")
    public ResponseEntity<Void> deleteQuestion(
            @PathVariable Long examId,
            @PathVariable Long attemptId,
            @PathVariable Long questionId
    ) {
        interviewService.deleteQuestion(examId, attemptId, questionId);
        return ResponseEntity.noContent().build();
    }
}
