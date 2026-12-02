package com.example.starter_project_2025.system.audit.guard;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.audit.AuditLogService;
import com.example.starter_project_2025.system.audit.AuditSupport;
import com.example.starter_project_2025.system.auth.audit.AuthAuditAction;
import com.example.starter_project_2025.system.auth.audit.AuthAuditRepository;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class SecurityAlertService {

    private static final String TARGET_URL = "/admin/security";

    private final SecurityAlertRepository alertRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;
    private final SecurityMailer securityMailer;
    private final UserBlockService userBlockService;
    private final AuthAuditRepository authAuditRepository;
    private final RefreshTokenService refreshTokenService;

    @Value("${app.security.auto-block.enabled:true}")
    private boolean autoBlockEnabled;

    @Value("${app.security.auto-block.alerts:3}")
    private int autoBlockAlerts;

    @Value("${app.security.auto-block.window-hours:24}")
    private int autoBlockWindowHours;

    @Value("${app.security.auto-block.days:1}")
    private int autoBlockDays;

    @Value("${app.security.sessions.max:5}")
    private int maxSessions;

    /** While an alert for the same caller is open and newer than this, repeats only bump a counter. */
    @Value("${app.security.alert.cooldown-minutes:30}")
    private long cooldownMinutes;

    @Transactional
    public void raise(
            RequestAbuseDetector.Detection detection,
            String subjectKey,
            Long userId,
            String email,
            String ip,
            String path
    ) {
        LocalDateTime now = LocalDateTime.now();

        SecurityAlert open = alertRepository
                .findFirstBySubjectKeyAndTypeAndStatusOrderByCreatedAtDesc(
                        subjectKey, detection.type(), SecurityAlert.STATUS_OPEN)
                .filter(a -> a.getLastSeenAt().isAfter(now.minusMinutes(cooldownMinutes)))
                .orElse(null);

        if (open != null) {
            open.setHits(open.getHits() + 1);
            open.setLastSeenAt(now);
            open.setRequestCount(Math.max(open.getRequestCount(), detection.count()));
            open.setLastPath(trim(path, 255));
            return;
        }

        SecurityAlert alert = alertRepository.save(SecurityAlert.builder()
                .type(detection.type())
                .status(SecurityAlert.STATUS_OPEN)
                .subjectKey(subjectKey)
                .userId(userId)
                .userEmail(email)
                .ipAddress(ip)
                .requestCount(detection.count())
                .windowSeconds(detection.windowSeconds())
                .lastPath(trim(path, 255))
                .hits(1)
                .lastSeenAt(now)
                .build());

        String who = email != null ? email : "IP " + ip;
        String[] text = describe(detection, who, path);
        String title = text[0];
        String message = text[1];

        List<User> admins = userRepository.findActiveAdmins();

        for (User admin : admins) {
            notificationService.createOnce(
                    admin.getId(),
                    "security-alert:" + alert.getId() + ":" + admin.getId(),
                    title,
                    trim(message, 500),
                    TARGET_URL);
        }

        securityMailer.alertToAdmins(alert.getId(), title, message, admins);

        auditLogService.logAs(
                userId, email != null ? email : "ip:" + ip,
                "SECURITY_ALERT", "SECURITY_ALERT", String.valueOf(alert.getId()),
                null,
                AuditSupport.json(
                        "type", detection.type(),
                        "requests", detection.count(),
                        "windowSeconds", detection.windowSeconds(),
                        "ip", ip,
                        "path", path),
                null, "SUCCESS");

        maybeAutoBlock(alert, detection, now);
    }

    /** Blocks a user automatically after repeated abuse alerts, so an attack stops without waiting for an admin. */
    private void maybeAutoBlock(SecurityAlert alert, RequestAbuseDetector.Detection detection, LocalDateTime now) {
        Long userId = alert.getUserId();

        if (!autoBlockEnabled || userId == null || !SecurityAlert.ABUSE_TYPES.contains(detection.type())) {
            return;
        }

        long recent = alertRepository.countByUserIdAndTypeInAndCreatedAtAfter(
                userId, SecurityAlert.ABUSE_TYPES, now.minusHours(autoBlockWindowHours));

        if (recent < autoBlockAlerts || !userBlockService.isAutoBlockable(userId)) {
            return;
        }

        String reason = "Auto-blocked: " + recent + " security alerts in " + autoBlockWindowHours + "h";
        userBlockService.block(userId, autoBlockDays, reason, null, "SYSTEM");

        for (User admin : userRepository.findActiveAdmins()) {
            notificationService.createOnce(
                    admin.getId(),
                    "security-auto-block:" + userId + ":" + alert.getId() + ":" + admin.getId(),
                    "User blocked automatically",
                    trim(alert.getUserEmail() + " was blocked for " + autoBlockDays
                            + " day(s) after " + recent + " security alerts.", 500),
                    TARGET_URL);
        }
    }

    /**
     * Checks a successful sign-in: warns about a first sign-in from a new IP address and about too many open
     * sessions. Own transaction, never throws, and never blocks the sign-in.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void checkLogin(User user, String ip) {
        try {
            if (user == null || user.getId() == null || ip == null) {
                return;
            }

            boolean hasHistory = authAuditRepository.existsByTargetUserIdAndAction(
                    user.getId(), AuthAuditAction.LOGIN_SUCCESS);

            if (hasHistory && !authAuditRepository.existsByTargetUserIdAndActionAndIpAddress(
                    user.getId(), AuthAuditAction.LOGIN_SUCCESS, ip)) {
                raise(new RequestAbuseDetector.Detection(SecurityAlert.TYPE_NEW_IP_LOGIN, 1, 0),
                        "user:" + user.getEmail() + ":login-ip", user.getId(), user.getEmail(), ip, "/api/auth/login");
            }

            // 0 or less switches the check off. The sign-in service already caps the open sessions per account
            // (app.auth.max-active-sessions), so an account at that cap would otherwise trigger on every login.
            if (maxSessions > 0) {
                int sessions = refreshTokenService.listActiveSessions(user.getId()).size();
                String subject = "user:" + user.getEmail() + ":sessions";

                // At most one such alert per account per day, whatever its status, so dismissing it
                // (or restarting the server) does not bring it straight back on the next login.
                if (sessions >= maxSessions && !alertRepository.existsBySubjectKeyAndTypeAndCreatedAtAfter(
                        subject, SecurityAlert.TYPE_MANY_SESSIONS, LocalDateTime.now().minusHours(24))) {
                    raise(new RequestAbuseDetector.Detection(SecurityAlert.TYPE_MANY_SESSIONS, sessions, 0),
                            subject, user.getId(), user.getEmail(), ip, "/api/auth/login");
                }
            }
        } catch (RuntimeException ex) {
            // monitoring must never break sign-in
        }
    }

    private static String[] describe(RequestAbuseDetector.Detection d, String who, String path) {
        String window = d.windowSeconds() + "s";

        return switch (d.type()) {
            case SecurityAlert.TYPE_BLOCKED_ATTEMPT -> new String[]{"Blocked user tried to sign in",
                    who + " is blocked but tried to sign in again. Review the block if needed."};
            case SecurityAlert.TYPE_RATE_LIMIT -> new String[]{"Suspicious request spam",
                    who + " sent " + d.count() + " requests in " + window + ". Review and block if needed."};
            case SecurityAlert.TYPE_MASS_DELETE -> new String[]{"Mass deletion detected",
                    who + " deleted " + d.count() + " records in " + window + ". Review and block if needed."};
            case SecurityAlert.TYPE_MASS_EXPORT -> new String[]{"Mass data export detected",
                    who + " exported data " + d.count() + " times in " + window + ". Review and block if needed."};
            case SecurityAlert.TYPE_PRIVILEGE_CHANGE -> new String[]{"Unusual role / permission changes",
                    who + " changed roles or permissions " + d.count() + " times in " + window + ". Please verify."};
            case SecurityAlert.TYPE_NEW_IP_LOGIN -> new String[]{"Sign-in from a new IP address",
                    who + " signed in from an IP address not used before. Check that it was them."};
            case SecurityAlert.TYPE_MANY_SESSIONS -> new String[]{"Too many open sessions",
                    who + " has " + d.count() + " active sessions. Consider signing the user out."};
            default -> new String[]{"Repeated unauthorized access",
                    who + " was denied " + d.count() + " times in " + window + ". Review and block if needed."};
        };
    }

    /**
     * A blocked account tried to sign in (or refresh a token). Runs in its own transaction because the
     * caller is about to throw, which would otherwise roll the alert back. Never throws.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void raiseBlockedAttempt(String email, String ip, String path) {
        try {
            if (email == null || email.isBlank()) {
                return;
            }

            User user = userRepository.findByEmail(email.trim()).orElse(null);

            if (user == null || !user.hasActiveLock()) {
                return;
            }

            raise(new RequestAbuseDetector.Detection(SecurityAlert.TYPE_BLOCKED_ATTEMPT, 1, 0),
                    "user:" + user.getEmail(), user.getId(), user.getEmail(), ip, path);
        } catch (RuntimeException ex) {
            // monitoring must never break sign-in
        }
    }

    @Transactional(readOnly = true)
    public Page<SecurityAlertDTO> list(String status, int page, int size) {
        PageRequest pageable = PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "lastSeenAt"));
        Page<SecurityAlert> result = status == null || status.isBlank()
                ? alertRepository.findAll(pageable)
                : alertRepository.findByStatus(status.trim().toUpperCase(), pageable);

        return result.map(a -> SecurityAlertDTO.from(a, blockedUntilOf(a.getUserId())));
    }

    @Transactional(readOnly = true)
    public long countOpen() {
        return alertRepository.countByStatus(SecurityAlert.STATUS_OPEN);
    }

    @Transactional
    public void dismiss(Long alertId, Long adminId, String adminEmail) {
        SecurityAlert alert = alertRepository.findById(alertId)
                .orElseThrow(() -> new ResourceNotFoundException("Security alert not found"));

        if (!SecurityAlert.STATUS_OPEN.equals(alert.getStatus())) {
            return;
        }

        alert.setStatus(SecurityAlert.STATUS_DISMISSED);
        alert.setResolvedAt(LocalDateTime.now());
        alert.setResolvedBy(adminEmail);

        auditLogService.logAs(adminId, adminEmail, "DISMISS", "SECURITY_ALERT",
                String.valueOf(alertId), null, null, null, "SUCCESS");
    }

    private LocalDateTime blockedUntilOf(Long userId) {
        if (userId == null) {
            return null;
        }

        return userRepository.findById(userId)
                .filter(User::isTemporarilyBlocked)
                .map(User::getBlockedUntil)
                .orElse(null);
    }

    private static String trim(String value, int max) {
        if (value == null) {
            return null;
        }

        return value.length() <= max ? value : value.substring(0, max);
    }
}
