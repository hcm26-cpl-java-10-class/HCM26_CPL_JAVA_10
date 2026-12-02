package com.example.starter_project_2025.system.rbac.useranomaly;

import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenRepository;
import com.example.starter_project_2025.system.auth.util.MailUtil;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.http.HttpStatus.BAD_REQUEST;

@Service
@RequiredArgsConstructor
@Slf4j
@FieldDefaults(level = AccessLevel.PRIVATE)
public class SessionAnomalyService {

    private static final String EMAIL_TEMPLATE = "email/session_security_notice";
    private static final String REFRESH_REUSE_DETAIL = "A previously rotated refresh token was used again.";
    private static final String UNKNOWN_DEVICE_DETAIL = "A sensitive account action was performed from an untrusted device.";

    final KnownDeviceRepository knownDeviceRepository;
    final SessionSecurityEventRepository eventRepository;
    final RefreshTokenRepository refreshTokenRepository;
    final UserRepository userRepository;
    final MailUtil mailUtil;
    final SessionAnomalyPolicy policy = new SessionAnomalyPolicy();

    @Value("${spring.mail.username:}")
    String hostEmail;

    @Value("${app.security.session-anomaly.enabled:true}")
    boolean enabled;

    @Value("${app.security.session-anomaly.notifications-enabled:true}")
    boolean notificationsEnabled;

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordSuccessfulLogin(Long userId, String deviceId, String userAgent) {
        if (!enabled || !StringUtils.hasText(deviceId)) return;
        Instant now = Instant.now();
        KnownDevice device = knownDeviceRepository.findByUserIdAndDeviceId(userId, deviceId)
                .orElseGet(() -> new KnownDevice(userId, deviceId, sanitizeUserAgent(userAgent), now));
        if (device.getId() != null) {
            device.seen(sanitizeUserAgent(userAgent), now);
        }
        knownDeviceRepository.save(device);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordSensitiveAction(
            Long userId,
            String sessionId,
            String deviceId,
            String ipAddress,
            String userAgent,
            String action
    ) {
        if (!enabled) return;
        KnownDevice device = StringUtils.hasText(deviceId)
                ? knownDeviceRepository.findByUserIdAndDeviceId(userId, deviceId).orElse(null)
                : null;
        if (!policy.shouldAlertForSensitiveAction(device != null, device != null && device.isTrusted())) return;

        User user = userRepository.findById(userId).orElse(null);
        SessionSecurityEvent event = eventRepository.save(new SessionSecurityEvent(
                userId,
                sessionId,
                SessionSecurityEventType.UNKNOWN_DEVICE_SENSITIVE_ACTION,
                SessionSecuritySeverity.MEDIUM,
                truncate(ipAddress, 64),
                sanitizeUserAgent(userAgent),
                deviceId,
                StringUtils.hasText(action) ? truncate(UNKNOWN_DEVICE_DETAIL + " Action: " + action, 240)
                        : UNKNOWN_DEVICE_DETAIL,
                Instant.now()
        ));
        sendNotification(user, "Security alert: sensitive action from an untrusted device",
                "A sensitive account action was performed from a device that is not marked as trusted. "
                        + "If this was not you, secure your account and revoke other sessions.");
        log.info("Recorded session security event id={} type={}", event.getId(), event.getType());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordRefreshTokenReuse(
            Long userId, String sessionId, String ipAddress, String userAgent, String deviceId
    ) {
        if (!enabled) return;
        if (StringUtils.hasText(sessionId)) {
            refreshTokenRepository.findAllBySessionIdAndRevokedFalse(sessionId).forEach(token -> {
                token.setRevoked(true);
                token.setRevokedReason("TOKEN_REUSE");
            });
        }
        if (StringUtils.hasText(sessionId)
                && eventRepository.findFirstBySessionIdAndTypeAndCreatedAtAfterOrderByCreatedAtDesc(
                        sessionId, SessionSecurityEventType.REFRESH_TOKEN_REUSE, Instant.now().minus(Duration.ofMinutes(5)))
                .isPresent()) {
            return;
        }

        User user = userRepository.findById(userId).orElse(null);
        eventRepository.save(new SessionSecurityEvent(
                userId,
                sessionId,
                SessionSecurityEventType.REFRESH_TOKEN_REUSE,
                SessionSecuritySeverity.HIGH,
                truncate(ipAddress, 64),
                sanitizeUserAgent(userAgent),
                deviceId,
                REFRESH_REUSE_DETAIL,
                Instant.now()
        ));
        sendNotification(user, "Security alert: refresh session revoked",
                "A previously replaced sign-in token was used again. All active tokens for that session have been revoked. "
                        + "Sign in again if this was you; otherwise change your password.");
    }

    @Transactional(readOnly = true)
    public Page<SessionSecurityEventDTO> search(
            SessionSecurityEventType type,
            SessionSecuritySeverity severity,
            Long userId,
            Boolean reviewed,
            Pageable pageable
    ) {
        Page<SessionSecurityEvent> events = eventRepository.search(type, severity, userId, reviewed, bounded(pageable));
        return mapPage(events);
    }

    @Transactional(readOnly = true)
    public Page<SessionSecurityEventDTO> getMyPendingEvents(Long userId, Pageable pageable) {
        Page<SessionSecurityEvent> events = eventRepository.findVisiblePendingForUser(
                userId, Instant.EPOCH, bounded(pageable));
        return mapPage(events);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public SessionSecurityEventDTO review(
            Long eventId,
            UserAnomalyReviewOutcome outcome,
            String note,
            Long reviewerId,
            String reviewerEmail
    ) {
        SessionSecurityEvent event = eventRepository.findById(eventId)
                .orElseThrow(() -> new ResponseStatusException(NOT_FOUND, "Session security event not found."));
        String normalizedNote = note == null || note.isBlank() ? null : note.strip();
        event.markReviewed(outcome, normalizedNote, reviewerId, reviewerEmail, Instant.now());
        return toDto(eventRepository.save(event), userRepository.findById(event.getUserId()).orElse(null));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void trustDevice(Long userId, String deviceId, String userAgent) {
        if (!StringUtils.hasText(deviceId)) {
            throw new ResponseStatusException(BAD_REQUEST, "This browser does not have a device identifier.");
        }
        KnownDevice device = knownDeviceRepository.findByUserIdAndDeviceId(userId, deviceId)
                .orElseGet(() -> new KnownDevice(userId, deviceId, sanitizeUserAgent(userAgent), Instant.now()));
        device.trust(Instant.now());
        knownDeviceRepository.save(device);
    }

    private Page<SessionSecurityEventDTO> mapPage(Page<SessionSecurityEvent> events) {
        Set<Long> userIds = events.getContent().stream().map(SessionSecurityEvent::getUserId).collect(Collectors.toSet());
        Map<Long, User> users = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, user -> user));
        return events.map(event -> toDto(event, users.get(event.getUserId())));
    }

    private SessionSecurityEventDTO toDto(SessionSecurityEvent event, User user) {
        String fullName = user == null || user.getFirstName() == null
                ? ""
                : user.getFirstName() + (user.getLastName() == null ? "" : " " + user.getLastName());
        return new SessionSecurityEventDTO(
                event.getId(),
                event.getUserId(),
                user == null ? null : user.getEmail(),
                fullName,
                event.getSessionId(),
                event.getType(),
                event.getSeverity(),
                event.getIpAddress(),
                event.getUserAgent(),
                event.getDeviceId(),
                event.getDetail(),
                event.getCreatedAt(),
                event.isReviewed(),
                event.getReviewOutcome(),
                event.getReviewNote(),
                event.getReviewedAt(),
                event.getReviewedByEmail()
        );
    }

    private void sendNotification(User user, String subject, String message) {
        if (!notificationsEnabled || user == null || !StringUtils.hasText(user.getEmail())) return;
        try {
            mailUtil.buildAndSendMail(
                    subject,
                    hostEmail,
                    user.getEmail(),
                    EMAIL_TEMPLATE,
                    List.of(Map.entry("message", message))
            );
        } catch (Exception exception) {
            log.warn("Could not send session security email for userId={}", user.getId(), exception);
        }
    }

    private static Pageable bounded(Pageable pageable) {
        int page = Math.max(0, pageable.getPageNumber());
        int size = Math.max(1, Math.min(pageable.getPageSize(), 100));
        Sort sort = pageable.getSort().isSorted() ? pageable.getSort() : Sort.by(Sort.Direction.DESC, "createdAt");
        return PageRequest.of(page, size, sort);
    }

    private static String sanitizeUserAgent(String value) {
        if (value == null) return null;
        return truncate(value.replaceAll("[\\r\\n\\t]", " ").strip(), 512);
    }

    private static String truncate(String value, int maxLength) {
        if (value == null) return null;
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
