package com.example.starter_project_2025.system.notification;

import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class SuspiciousLoginNotificationPublisher {

    private static final String DETECTION_URL = "/ai-abnormal-user-detection";
    private static final String USER_MESSAGE = "We detected suspicious login activity on your account. "
            + "If this was not you, change your password immediately.";

    private final NotificationService notificationService;
    private final UserRepository userRepository;

    public void publishAfterCommit(
            Long alertId,
            Long accountUserId,
            String accountName,
            String accountEmail,
            String severity
    ) {
        List<Command> commands = new ArrayList<>();
        String identity = accountName == null || accountName.isBlank() ? accountEmail : accountName;
        String adminMessage = "Suspicious login detected for " + identity + " (" + severity
                + "). Review it on the AI Abnormal User Detection page.";
        String eventSuffix = alertId + ":" + severity;

        try {
            userRepository.findActiveUsersByRoleName("ADMIN").forEach(admin ->
                    commands.add(new Command(
                            admin.getId(),
                            "suspicious-login-admin:" + eventSuffix + ":" + admin.getId(),
                            "SUSPICIOUS_LOGIN_ADMIN",
                            alertId,
                            "Suspicious login detected",
                            adminMessage,
                            DETECTION_URL + "?alertId=" + alertId
                    )));
        } catch (RuntimeException exception) {
            log.error("Could not resolve administrators for suspicious login alert {}", alertId, exception);
        }

        commands.add(new Command(
                accountUserId,
                "suspicious-login-user:" + eventSuffix + ":" + accountUserId,
                "SUSPICIOUS_LOGIN_USER",
                alertId,
                "Suspicious login activity",
                USER_MESSAGE,
                "/change-password"
        ));

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    createNotifications(commands, alertId);
                }
            });
        } else {
            createNotifications(commands, alertId);
        }
    }

    private void createNotifications(List<Command> commands, Long alertId) {
        for (Command command : commands) {
            try {
                notificationService.createAlertOnce(
                        command.userId(),
                        command.eventKey(),
                        command.type(),
                        command.alertId(),
                        command.title(),
                        command.message(),
                        command.targetUrl()
                );
            } catch (RuntimeException exception) {
                log.error(
                        "Could not create {} notification for suspicious login alert {} and user {}",
                        command.type(),
                        alertId,
                        command.userId(),
                        exception
                );
            }
        }
    }

    private record Command(
            Long userId,
            String eventKey,
            String type,
            Long alertId,
            String title,
            String message,
            String targetUrl
    ) {
    }
}
