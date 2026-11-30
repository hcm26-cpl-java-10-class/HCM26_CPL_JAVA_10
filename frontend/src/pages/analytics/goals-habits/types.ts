export interface StudyPeriodComparison {
  periodLabel: string;
  historicalPlannedHours: number;
  actualHours: number;
  remainingHours: number;
  achievementPercentage: number;
  isCurrentPeriod?: boolean;
}

export interface GoalsAndHabitsData {
  kpi: {
    totalRecordedMinutes: number;
    plannedStudyMinutes: number;
    studyGoalAchievement: number; // %
    activeLearningDays: number;
    currentStreak: number;
    longestStreak: number;
    completedPersonalObjectives: number;
    totalPersonalObjectives: number;
  };
  studyTimeComparison: {
    weekly: StudyPeriodComparison[];
    monthly: StudyPeriodComparison[];
  };
}
