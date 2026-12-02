package com.example.starter_project_2025.system.notification;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.notification.email.EmailDispatchService;
import com.example.starter_project_2025.system.notification.email.EmailSendRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;

import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class NotificationReadEmailService {
    private static final String STUDENT_TRANSFER_APPROVED_PREFIX = "student-transfer-approved:";

    private final NotificationRepository notificationRepository;
    private final EmailDispatchService emailDispatchService;

    @Transactional
    public void sendTransferEmailWhenRead(Long userId, Long notificationId) {
        Notification notification = notificationRepository.findByIdAndUser_Id(notificationId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        String eventKey = notification.getEventKey();
        if (eventKey == null || !eventKey.startsWith(STUDENT_TRANSFER_APPROVED_PREFIX)) {
            return;
        }

        String transferId = eventKey.substring(STUDENT_TRANSFER_APPROVED_PREFIX.length());
        String idempotencyKey = "notification-read:" + notificationId;
        String subject = notification.getTitle() == null || notification.getTitle().isBlank()
                ? "Student transfer approved"
                : notification.getTitle();
        String bodyHtml = "<p>" + HtmlUtils.htmlEscape(notification.getMessage()) + "</p>";
        NotificationCategory category = notification.getCategory() == null
                ? NotificationCategory.SYSTEM
                : notification.getCategory();

        EmailSendRequest request = new EmailSendRequest(
                null,
                subject,
                bodyHtml,
                category,
                "STUDENT_TRANSFER:" + transferId,
                null,
                List.of(userId),
                List.of(),
                Map.of(),
                idempotencyKey,
                true
        );
        EmailSendRequest.BatchResult result = emailDispatchService.send(
                notification.getTenantId(),
                null,
                null,
                idempotencyKey,
                request
        );
        if (result.failedCount() > 0) {
            throw new IllegalStateException("Could not queue transfer notification email");
        }
    }
}
