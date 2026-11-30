import type { GoalsAndHabitsData } from "./types";

export const mockGoalsAndHabitsData: GoalsAndHabitsData = {
  kpi: {
    totalRecordedMinutes: 2550, // 42h 30m
    plannedStudyMinutes: 3000, // 50h 00m
    studyGoalAchievement: 85,
    activeLearningDays: 24,
    currentStreak: 6,
    longestStreak: 14,
    completedPersonalObjectives: 12,
    totalPersonalObjectives: 15,
  },
  studyTimeComparison: {
    weekly: [
      {
        periodLabel: "Week 1 (Nov 1-7)",
        historicalPlannedHours: 10,
        actualHours: 11.25,
        remainingHours: 0,
        achievementPercentage: 112.5,
      },
      {
        periodLabel: "Week 2 (Nov 8-14)",
        historicalPlannedHours: 12,
        actualHours: 9.5,
        remainingHours: 2.5,
        achievementPercentage: 79.2,
      },
      {
        periodLabel: "Week 3 (Nov 15-21)",
        historicalPlannedHours: 14,
        actualHours: 14.0,
        remainingHours: 0,
        achievementPercentage: 100,
      },
      {
        periodLabel: "Week 4 (Nov 22-28)",
        historicalPlannedHours: 14,
        actualHours: 10.5,
        remainingHours: 3.5,
        achievementPercentage: 75,
        isCurrentPeriod: true,
      },
    ],
    monthly: [
      {
        periodLabel: "Aug 2026",
        historicalPlannedHours: 36,
        actualHours: 32,
        remainingHours: 4,
        achievementPercentage: 88.9,
      },
      {
        periodLabel: "Sep 2026",
        historicalPlannedHours: 40,
        actualHours: 42.5,
        remainingHours: 0,
        achievementPercentage: 106.3,
      },
      {
        periodLabel: "Oct 2026",
        historicalPlannedHours: 45,
        actualHours: 46,
        remainingHours: 0,
        achievementPercentage: 102.2,
      },
      {
        periodLabel: "Nov 2026",
        historicalPlannedHours: 50,
        actualHours: 42.5,
        remainingHours: 7.5,
        achievementPercentage: 85,
        isCurrentPeriod: true,
      },
    ],
  },
};
