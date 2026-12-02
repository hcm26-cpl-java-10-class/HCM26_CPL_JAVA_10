
package com.example.starter_project_2025.system.audit;

import com.example.starter_project_2025.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuditLogServiceImpl implements AuditLogService {

    private final AuditLogRepository auditLogRepository;
    private final AuditDataSanitizer auditDataSanitizer;
    private final com.example.starter_project_2025.system.audit.guard.AuditActivityMonitor activityMonitor;

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logLogout(
            Long actorId,
            String actorEmail,
            String correlationId,
            String result
    ) {
        AuditLog auditLog = AuditLog.builder()
                .actorId(actorId)
                .actorEmail(actorEmail)
                .action("LOGOUT")
                .entityType("AUTH")
                .entityId(actorId != null ? String.valueOf(actorId) : null)
                .oldValue(null)
                .newValue(null)
                .correlationId(correlationId)
                .build();

        auditLog.setResult(result);
        auditLogRepository.save(auditLog);
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logLoginFailure(String email, String correlationId) {
        AuditLog auditLog = AuditLog.builder()
                .actorId(null)
                .actorEmail(email)
                .action("LOGIN")
                .entityType("AUTH")
                .entityId(null)
                .oldValue(null)
                .newValue(null)
                .correlationId(correlationId)
                .build();

        auditLog.setResult("FAILURE");
        auditLogRepository.save(auditLog);
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void log(
            String action,
            String entityType,
            String entityId,
            String oldValue,
            String newValue,
            String correlationId,
            String result
    ) {
        Long actorId = null;
        String actorEmail = "SYSTEM";

        Authentication auth =
                SecurityContextHolder.getContext().getAuthentication();

        if (auth != null && auth.isAuthenticated()
                && !"anonymousUser".equals(auth.getPrincipal())) {

            Object principal = auth.getPrincipal();

            if (principal instanceof UserPrincipal userPrincipal) {
                actorId = userPrincipal.getUser().getId();
                actorEmail = userPrincipal.getUsername();
            } else {
                actorEmail = auth.getName();
            }
        }

        save(actorId, actorEmail, action, entityType, entityId,
                oldValue, newValue, correlationId, result);
    }

    @Override
    public void logEvent(
            String action,
            String entityType,
            String entityId,
            String oldValue,
            String newValue
    ) {
        log(action, entityType, entityId, oldValue, newValue,
                UUID.randomUUID().toString(), "SUCCESS");
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logEventAs(
            Long actorId,
            String actorEmail,
            String action,
            String entityType,
            String entityId,
            String oldValue,
            String newValue
    ) {
        save(actorId, actorEmail, action, entityType, entityId,
                oldValue, newValue, UUID.randomUUID().toString(), "SUCCESS");
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logAs(
            Long actorId,
            String actorEmail,
            String action,
            String entityType,
            String entityId,
            String oldValue,
            String newValue,
            String correlationId,
            String result
    ) {
        save(
                actorId,
                actorEmail != null ? actorEmail : "SYSTEM",
                action,
                entityType,
                entityId,
                oldValue,
                newValue,
                correlationId != null ? correlationId : UUID.randomUUID().toString(),
                result
        );
    }

    private void save(
            Long actorId,
            String actorEmail,
            String action,
            String entityType,
            String entityId,
            String oldValue,
            String newValue,
            String correlationId,
            String result
    ) {
        AuditLog auditLog = AuditLog.builder()
                .actorId(actorId)
                .actorEmail(actorEmail)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .oldValue(auditDataSanitizer.sanitize(oldValue))
                .newValue(auditDataSanitizer.sanitize(newValue))
                .correlationId(correlationId)
                .build();

        auditLog.setResult(result);
        auditLogRepository.save(auditLog);

        activityMonitor.record(actorId, actorEmail, action, entityType, correlationId);
    }
}
