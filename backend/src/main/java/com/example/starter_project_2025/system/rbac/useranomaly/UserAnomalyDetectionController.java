package com.example.starter_project_2025.system.rbac.useranomaly;

import io.swagger.v3.oas.annotations.tags.Tag;
import com.example.starter_project_2025.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/ai-abnormal-user-detection")
@Tag(name = "AI Abnormal User Detection")
@PreAuthorize("hasAuthority('USER_READ')")
public class UserAnomalyDetectionController {

    private final UserAnomalyDetectionService detectionService;

    @GetMapping
    public UserAnomalyDetectionDTO detect() {
        return detectionService.detect();
    }

    @PostMapping("/ai-analysis")
    public UserAnomalyDetectionDTO analyze() {
        return detectionService.analyze();
    }

    @GetMapping("/{userId}/activity")
    public LoginActivityTimelineDTO getActivityTimeline(
            @PathVariable Long userId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return detectionService.getActivityTimeline(userId, page, size);
    }

    @PostMapping("/{userId}/review")
    @PreAuthorize("hasRole('ADMIN')")
    public UserAnomalyReviewDTO markReviewed(
            @PathVariable Long userId,
            @AuthenticationPrincipal UserPrincipal reviewer
    ) {
        return detectionService.markReviewed(
                userId,
                reviewer.getUser().getId(),
                reviewer.getUser().getEmail()
        );
    }
}
