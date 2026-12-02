package com.example.starter_project_2025.system.auth.loginactivity;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Service
@RequiredArgsConstructor
@Slf4j
public class LoginActivityCleanupJob {

    private final LoginActivityEventRepository eventRepository;
    private final LoginLockoutEventRepository lockoutEventRepository;

    @Value("${app.security.login-activity-retention-days:90}")
    private int retentionDays;

    @Transactional
    @Scheduled(cron = "0 0 3 * * ?")
    public void cleanLoginActivity() {
        int effectiveRetentionDays = Math.max(1, retentionDays);
        Instant cutoff = Instant.now().minus(effectiveRetentionDays, ChronoUnit.DAYS);
        long deleted = eventRepository.deleteByOccurredAtBefore(cutoff);
        long deletedLockouts = lockoutEventRepository.deleteByLockedAtBefore(cutoff);
        log.info("[CRON] Deleted {} login activity events older than {} days", deleted, effectiveRetentionDays);
        log.info("[CRON] Deleted {} login lockout events older than {} days", deletedLockouts, effectiveRetentionDays);
    }
}
