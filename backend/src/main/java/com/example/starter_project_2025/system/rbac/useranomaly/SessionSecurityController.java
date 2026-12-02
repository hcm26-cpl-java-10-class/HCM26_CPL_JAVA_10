package com.example.starter_project_2025.system.rbac.useranomaly;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.auth.util.CookieUtil;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class SessionSecurityController {

    SessionAnomalyService sessionAnomalyService;
    CookieUtil cookieUtil;

    @GetMapping("/api/ai-abnormal-user-detection/session-events")
    @PreAuthorize("hasAuthority('USER_READ') and hasRole('ADMIN')")
    public Page<SessionSecurityEventDTO> search(
            @RequestParam(required = false) SessionSecurityEventType type,
            @RequestParam(required = false) SessionSecuritySeverity severity,
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false) Boolean reviewed,
            @PageableDefault(size = 20, sort = "createdAt",
                    direction = org.springframework.data.domain.Sort.Direction.DESC) Pageable pageable
    ) {
        return sessionAnomalyService.search(type, severity, userId, reviewed, pageable);
    }

    @PostMapping("/api/ai-abnormal-user-detection/session-events/{eventId}/review")
    @PreAuthorize("hasAuthority('USER_READ') and hasRole('ADMIN')")
    public SessionSecurityEventDTO review(
            @PathVariable Long eventId,
            @Valid @RequestBody SessionSecurityReviewRequest request,
            @AuthenticationPrincipal UserPrincipal reviewer
    ) {
        return sessionAnomalyService.review(
                eventId,
                request.outcome(),
                request.note(),
                reviewer.getUser().getId(),
                reviewer.getUser().getEmail()
        );
    }

    @GetMapping("/api/session-security/my-events")
    @PreAuthorize("isAuthenticated()")
    public Page<SessionSecurityEventDTO> myPendingEvents(
            @AuthenticationPrincipal UserPrincipal principal,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return sessionAnomalyService.getMyPendingEvents(principal.getUser().getId(), pageable);
    }

    @PostMapping("/api/session-security/devices/trust")
    @PreAuthorize("isAuthenticated()")
    public Map<String, String> trustCurrentDevice(
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest request
    ) {
        String deviceId = cookieUtil.getDeviceIdFromCookie(request).orElse(null);
        sessionAnomalyService.trustDevice(
                principal.getUser().getId(),
                deviceId,
                request.getHeader("User-Agent")
        );
        return Map.of("status", "trusted");
    }
}
