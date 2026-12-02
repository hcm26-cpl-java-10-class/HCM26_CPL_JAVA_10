package com.example.starter_project_2025.system.rbac.useranomaly;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;

@DataJpaTest
class UserAnomalyAlertRepositoryTest {

    @Autowired
    private UserAnomalyAlertRepository repository;

    @Test
    void persistsAlertSnapshot() {
        Instant lastActivity = Instant.parse("2026-01-01T10:00:00Z");
        repository.saveAndFlush(new UserAnomalyAlert(
                17L,
                "HIGH",
                5L,
                10L,
                20L,
                1L,
                30L,
                5L,
                10L,
                20L,
                lastActivity
        ));

        UserAnomalyAlert alert = repository.findFirstByUserId(17L).orElseThrow();

        assertEquals(lastActivity, alert.getLastActivityAt());
        assertEquals(20L, alert.getFailuresLast7Days());
        assertEquals(5L, alert.getThresholdFailures15Minutes());
        assertEquals(5L, alert.getPeakFailed15m());
        assertEquals(10L, alert.getPeakFailed24h());
        assertEquals(20L, alert.getPeakFailed7d());
        assertEquals("HIGH", alert.getPeakSeverity());
        assertEquals("15_MINUTES", alert.getTriggeredRule());
        assertEquals(lastActivity, alert.getTriggeredAt());
    }

    @Test
    void retainsMaximumFailureCountsAcrossAlertUpdates() {
        UserAnomalyAlert alert = new UserAnomalyAlert(
                18L, "HIGH", 5L, 10L, 20L, 0L, 30L, 5L, 10L, 20L,
                Instant.parse("2026-01-01T10:00:00Z")
        );

        alert.updateSnapshot(
                18L, "LOW", 1L, 4L, 8L, 0L, 31L, 5L, 10L, 20L,
                Instant.parse("2026-01-02T10:00:00Z")
        );

        assertEquals(1L, alert.getFailuresLast15Minutes());
        assertEquals(4L, alert.getFailuresLast24Hours());
        assertEquals(8L, alert.getFailuresLast7Days());
        assertEquals(5L, alert.getPeakFailed15m());
        assertEquals(10L, alert.getPeakFailed24h());
        assertEquals(20L, alert.getPeakFailed7d());
        assertEquals("HIGH", alert.getPeakSeverity());
        assertEquals("LOW", alert.getSeverity());
    }
}
