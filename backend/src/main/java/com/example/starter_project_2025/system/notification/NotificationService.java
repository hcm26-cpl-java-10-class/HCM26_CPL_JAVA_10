package com.example.starter_project_2025.system.notification;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public NotificationListDTO getForUser(Long userId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(1, Math.min(size, 100));
        Page<Notification> notifications = notificationRepository.findByUser_IdOrderByCreatedAtDesc(
                userId,
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"))
        );
        return new NotificationListDTO(
                notifications.getContent()
                        .stream()
                        .map(NotificationDTO::from)
                        .toList(),
                notificationRepository.countByUser_IdAndReadAtIsNull(userId),
                notifications.getNumber(),
                notifications.getSize(),
                notifications.getTotalElements(),
                notifications.getTotalPages(),
                notificationRepository.existsByUser_IdAndTypeAndReadAtIsNull(
                        userId,
                        "SUSPICIOUS_LOGIN_USER"
                )
        );
    }

    @Transactional
    public void createOnce(Long userId, String eventKey, String title, String message, String targetUrl) {
        if (notificationRepository.existsByEventKey(eventKey)) {
            notificationRepository.updateTargetUrlByEventKey(eventKey, targetUrl);
            return;
        }
        notificationRepository.save(Notification.builder()
                .user(userRepository.getReferenceById(userId))
                .eventKey(eventKey)
                .type("GENERAL")
                .title(title)
                .message(message)
                .targetUrl(targetUrl)
                .build());
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void createAlertOnce(
            Long userId,
            String eventKey,
            String type,
            Long alertId,
            String title,
            String message,
            String targetUrl
    ) {
        if (notificationRepository.existsByEventKey(eventKey)) {
            return;
        }
        notificationRepository.save(Notification.builder()
                .user(userRepository.getReferenceById(userId))
                .eventKey(eventKey)
                .type(type)
                .alertId(alertId)
                .title(title)
                .message(message)
                .targetUrl(targetUrl)
                .build());
    }

    @Transactional
    public void markRead(Long userId, Long notificationId) {
        Notification notification = notificationRepository.findByIdAndUser_Id(notificationId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        if (notification.getReadAt() == null) {
            notification.setReadAt(LocalDateTime.now());
        }
    }

    @Transactional
    public void markAllRead(Long userId) {
        notificationRepository.markAllRead(userId, LocalDateTime.now());
    }
}
