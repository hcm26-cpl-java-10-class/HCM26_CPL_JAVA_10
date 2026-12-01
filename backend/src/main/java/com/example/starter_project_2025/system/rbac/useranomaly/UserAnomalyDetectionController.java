package com.example.starter_project_2025.system.rbac.useranomaly;

import io.swagger.v3.oas.annotations.tags.Tag;
import com.example.starter_project_2025.security.UserPrincipal;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import jakarta.validation.Valid;

@RestController
@RequiredArgsConstructor
@Validated
@RequestMapping("/api/ai-abnormal-user-detection")
@Tag(name = "Abnormal Account Activity")
@PreAuthorize("hasAuthority('USER_READ')")
public class UserAnomalyDetectionController {

    private final UserAnomalyDetectionService detectionService;

    @GetMapping
    public UserAnomalyDetectionDTO detect() {
        return detectionService.detect();
    }

    @GetMapping("/locked-accounts")
    @PreAuthorize("hasAuthority('USER_READ') and hasRole('ADMIN')")
    public LockedAccountPageDTO getLockedAccounts(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "10") @Min(1) @Max(100) int size,
            @RequestParam(defaultValue = "false") boolean requiresAdminUnlock,
            @RequestParam(defaultValue = "false") boolean loginProtectionRequiresAdminUnlock,
            @RequestParam(required = false) @Size(max = 100) String search
    ) {
        return detectionService.getLockedAccounts(
                page, size, requiresAdminUnlock, loginProtectionRequiresAdminUnlock, search);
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
            @Valid @RequestBody UserAnomalyReviewRequest reviewRequest,
            @AuthenticationPrincipal UserPrincipal reviewer
    ) {
        return detectionService.markReviewed(
                userId,
                reviewer.getUser().getId(),
                reviewer.getUser().getEmail(),
                reviewRequest
        );
    }
}
