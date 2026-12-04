package com.example.starter_project_2025.system.demo.certificate.forecast;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Persists daily certificate prediction snapshots automatically so trend history
 * builds up over time without manual refreshes. Respects {@code app.scheduling.enabled}.
 */
@Component
@ConditionalOnProperty(name = "app.scheduling.enabled", havingValue = "true", matchIfMissing = true)
@RequiredArgsConstructor
@Slf4j
public class CertificateForecastScheduler {

    private final CertificateForecastService forecastService;

    @Scheduled(cron = "${app.certificate.forecast.snapshot-cron:0 15 2 * * *}")
    public void captureDailySnapshots() {
        try {
            var result = forecastService.refreshAllCoursesScheduled();
            log.info("Daily certificate forecast snapshot completed: {} enrollments processed, {} snapshots saved ({})",
                    result.processedEnrollments(), result.snapshotsSaved(), result.modelVersion());
        } catch (Exception ex) {
            log.error("Daily certificate forecast snapshot failed: {}", ex.getMessage(), ex);
        }
    }
}
