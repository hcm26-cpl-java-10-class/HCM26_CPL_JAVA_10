package com.example.starter_project_2025.system.audit.guard;

import com.example.starter_project_2025.system.notification.NotificationCategory;
import com.example.starter_project_2025.system.notification.email.EmailOutboxService;
import com.example.starter_project_2025.system.rbac.user.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.util.HtmlUtils;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Sends security e-mails through the shared e-mail outbox (same queue, retry and idempotency as the other
 * modules). E-mails are queued after the surrounding transaction commits and failures are only logged.
 */
@Component
public class SecurityMailer {

    private static final Logger log = LoggerFactory.getLogger(SecurityMailer.class);
    private static final DateTimeFormatter FORMAT = DateTimeFormatter.ofPattern("dd MMM yyyy, HH:mm");

    private final ObjectProvider<EmailOutboxService> outbox;

    @Value("${app.security.email.enabled:true}")
    private boolean enabled;

    public SecurityMailer(ObjectProvider<EmailOutboxService> outbox) {
        this.outbox = outbox;
    }

    /** Tells every administrator about a new security alert. */
    public void alertToAdmins(Long alertId, String title, String message, List<User> admins) {
        for (User admin : admins) {
            queue(admin, "security-alert-mail:" + alertId + ":" + admin.getId(), "SECURITY_ALERT",
                    "alert:" + alertId, "[Security] " + title,
                    page(title, message, "Open the Security page in the admin area to review it and decide whether to block."));
        }
    }

    /** Tells a user that the account has been blocked. */
    public void userBlocked(User user, LocalDateTime until, String reason) {
        String text = "Your account has been temporarily blocked until " + FORMAT.format(until) + "."
                + (reason == null || reason.isBlank() ? "" : " Reason: " + reason + ".");
        queue(user, "account-blocked-mail:" + user.getId() + ":" + until, "ACCOUNT_BLOCKED",
                "user:" + user.getId(), "Your account has been blocked",
                page("Account blocked", text, "The block is lifted automatically on that date. Contact an administrator if you think this is a mistake."));
    }

    /** Tells a user to reset the password. */
    public void passwordResetRequested(User user) {
        queue(user, "password-reset-requested-mail:" + user.getId() + ":" + System.currentTimeMillis(),
                "PASSWORD_RESET_REQUESTED", "user:" + user.getId(), "Please reset your password",
                page("Password reset requested",
                        "An administrator asked you to reset your password and signed you out of all devices.",
                        "Use the reset link sent in a separate e-mail, or the \"Forgot password\" page, to choose a new password."));
    }

    private void queue(User user, String key, String template, String context, String subject, String html) {
        if (!enabled || user == null || user.getEmail() == null || user.getEmail().isBlank()) {
            return;
        }

        Runnable task = () -> {
            try {
                EmailOutboxService service = outbox.getIfAvailable();

                if (service != null) {
                    service.enqueue(new EmailOutboxService.EnqueueCommand(
                            user.getTenantId(), key, null, user.getId(), user.getEmail(),
                            NotificationCategory.SYSTEM, template, 1, context, subject, html, null, false));
                }
            } catch (RuntimeException ex) {
                log.warn("Could not queue security e-mail to {}: {}", user.getEmail(), ex.getMessage());
            }
        };

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    task.run();
                }
            });
        } else {
            task.run();
        }
    }

    private static String page(String title, String message, String footer) {
        return "<div style=\"font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;"
                + "border:1px solid #e5e7eb;border-radius:12px\">"
                + "<h2 style=\"margin:0 0 12px;color:#b91c1c\">" + HtmlUtils.htmlEscape(title) + "</h2>"
                + "<p style=\"font-size:14px;line-height:1.6;color:#111827\">" + HtmlUtils.htmlEscape(message) + "</p>"
                + "<p style=\"font-size:12px;color:#6b7280\">" + HtmlUtils.htmlEscape(footer) + "</p></div>";
    }
}
