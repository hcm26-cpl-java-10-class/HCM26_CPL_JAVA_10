package com.example.starter_project_2025.system.exam.grading.pending;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttemptStatus;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/** GET /api/exams/pending-grading-count : number of attempts with essay / coding answers not graded yet. */
@RestController
@RequestMapping("/api/exams/pending-grading-count")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'TEACHER')")
public class PendingGradingController {

    private final PendingGradingRepository repository;

    @GetMapping
    @Transactional(readOnly = true)
    public Map<String, Long> get(@AuthenticationPrincipal UserPrincipal principal) {
        if (principal == null || principal.getUser() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Please log in first");
        }
        boolean admin = principal.getUser().getRoles() != null && principal.getUser().getRoles().stream()
                .anyMatch(r -> "ADMIN".equalsIgnoreCase(r.getName()));
        long count = repository.countWaiting(
                List.of(ExamAttemptStatus.PENDING_REVIEW, ExamAttemptStatus.EXPIRED),
                List.of(QuestionType.ESSAY, QuestionType.CODING),
                admin, principal.getUser().getId());
        return Map.of("count", count);
    }
}
