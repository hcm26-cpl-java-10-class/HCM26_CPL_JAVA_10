package com.example.starter_project_2025.system.audit.guard;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Watches what is written to the audit log and raises a {@link SecurityAlert} when one user performs an
 * unusual burst of sensitive actions: mass deletion, mass export or repeated role/permission changes.
 * Counters are in memory (sliding windows) and a failure here never affects the audited operation.
 */
@Component
public class AuditActivityMonitor {

    private static final Logger log = LoggerFactory.getLogger(AuditActivityMonitor.class);

    private static final Set<String> PRIVILEGE_ENTITIES = Set.of("ROLE", "PERMISSION", "ROLE_PERMISSION", "USER_ROLE");
    private static final Set<String> SECURITY_ENTITIES = Set.of("SECURITY_ALERT", "USER_SESSION", "IP_ADDRESS");

    private final ObjectProvider<SecurityAlertService> alertService;
    private final Map<String, Deque<Long>> windows = new ConcurrentHashMap<>();

    @Value("${app.security.mass-delete.max:20}")
    private int deleteMax;
    @Value("${app.security.mass-delete.window-seconds:300}")
    private int deleteWindow;
    @Value("${app.security.mass-export.max:5}")
    private int exportMax;
    @Value("${app.security.mass-export.window-seconds:600}")
    private int exportWindow;
    @Value("${app.security.privilege-change.max:5}")
    private int privilegeMax;
    @Value("${app.security.privilege-change.window-seconds:600}")
    private int privilegeWindow;

    public AuditActivityMonitor(ObjectProvider<SecurityAlertService> alertService) {
        this.alertService = alertService;
    }

    public void record(Long actorId, String actorEmail, String action, String entityType, String correlationId) {
        try {
            if (actorId == null || action == null || entityType == null
                    || (correlationId != null && correlationId.startsWith("demo-seed-"))
                    || SECURITY_ENTITIES.contains(entityType)) {
                return;
            }

            if ("DELETE".equals(action)) {
                check(SecurityAlert.TYPE_MASS_DELETE, "delete", actorId, actorEmail, deleteMax, deleteWindow,
                        "Bulk deletion");
            } else if ("EXPORT".equals(action)) {
                check(SecurityAlert.TYPE_MASS_EXPORT, "export", actorId, actorEmail, exportMax, exportWindow,
                        "Bulk export");
            }

            if (PRIVILEGE_ENTITIES.contains(entityType)) {
                check(SecurityAlert.TYPE_PRIVILEGE_CHANGE, "privilege", actorId, actorEmail,
                        privilegeMax, privilegeWindow, "Role / permission changes");
            }
        } catch (RuntimeException ex) {
            log.warn("Audit activity monitoring failed: {}", ex.getMessage());
        }
    }

    private void check(String type, String bucket, Long actorId, String actorEmail,
                       int max, int windowSeconds, String detail) {
        if (max <= 0) {
            return;
        }

        long now = System.currentTimeMillis();
        long from = now - windowSeconds * 1000L;
        Deque<Long> hits = windows.computeIfAbsent(bucket + ":" + actorId, k -> new ArrayDeque<>());
        int count;

        synchronized (hits) {
            while (!hits.isEmpty() && hits.peekFirst() < from) {
                hits.pollFirst();
            }
            hits.addLast(now);
            count = hits.size();
        }

        if (count >= max) {
            SecurityAlertService service = alertService.getIfAvailable();

            if (service != null) {
                service.raise(new RequestAbuseDetector.Detection(type, count, windowSeconds),
                        "user:" + actorEmail + ":" + type, actorId, actorEmail, null, detail);
            }
        }
    }
}
