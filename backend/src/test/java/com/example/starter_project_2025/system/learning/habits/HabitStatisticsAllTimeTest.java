package com.example.starter_project_2025.system.learning.habits;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.TreeMap;

import static org.assertj.core.api.Assertions.assertThat;

class HabitStatisticsAllTimeTest {

    @Test
    void preservesPastSevenDayStreakUnlockEvenWhenCurrentStreakResetsToZero() {
        TreeMap<LocalDate, Long> days = new TreeMap<>();
        LocalDate start = LocalDate.of(2026, 10, 1);
        for (int i = 0; i < 8; i++) {
            days.put(start.plusDays(i), 3600L);
        }
        days.put(LocalDate.of(2026, 11, 15), 20400L); // 5h 40m peak day

        LocalDate today = LocalDate.of(2026, 11, 30);
        var stats = HabitStatistics.computeAllTimeStudyStats(days, today, 900L);

        assertThat(stats.currentStreak()).isEqualTo(0);
        assertThat(stats.longestStreak()).isEqualTo(8);
        assertThat(stats.longestStreakEndDate()).isEqualTo(LocalDate.of(2026, 10, 8));
        assertThat(stats.sevenDayStreakUnlockedOn()).isEqualTo(LocalDate.of(2026, 10, 7));
        assertThat(stats.thirtyDayStreakUnlockedOn()).isNull();
        assertThat(stats.maxDayDate()).isEqualTo(LocalDate.of(2026, 11, 15));
        assertThat(stats.maxDaySeconds()).isEqualTo(20400L);
        assertThat(stats.hundredHoursUnlockedOn()).isNull();
    }

    @Test
    void detectsHundredHoursAndThirtyDayStreakUnlockDates() {
        TreeMap<LocalDate, Long> days = new TreeMap<>();
        LocalDate start = LocalDate.of(2026, 9, 1);
        for (int i = 0; i < 30; i++) {
            days.put(start.plusDays(i), 14400L); // 4 hours/day -> crosses 100h on day 25
        }

        LocalDate today = LocalDate.of(2026, 9, 30);
        var stats = HabitStatistics.computeAllTimeStudyStats(days, today, 900L);

        assertThat(stats.currentStreak()).isEqualTo(30);
        assertThat(stats.longestStreak()).isEqualTo(30);
        assertThat(stats.sevenDayStreakUnlockedOn()).isEqualTo(LocalDate.of(2026, 9, 7));
        assertThat(stats.hundredHoursUnlockedOn()).isEqualTo(LocalDate.of(2026, 9, 25));
        assertThat(stats.thirtyDayStreakUnlockedOn()).isEqualTo(LocalDate.of(2026, 9, 30));
    }
}
