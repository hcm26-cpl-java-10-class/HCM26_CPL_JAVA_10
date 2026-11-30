export interface PersonalBestRecord {
  id: string;
  label: string;
  value: string;
  achievedContext: string;
  iconType: "streak" | "time" | "lessons" | "score";
}

export type MilestoneCategory = "COURSE" | "STUDY_TIME" | "STREAK" | "ROADMAP";

export interface MilestoneItem {
  id: string;
  title: string;
  description: string;
  category: MilestoneCategory;
  isUnlocked: boolean;
  unlockedDate?: string;
  unlockedContext?: string;
  currentProgress?: number;
  targetValue?: number;
  unit?: string;
}

export interface MonthlyAchievementStat {
  monthLabel: string;
  unlockedCount: number;
}

export interface LearningMilestonesData {
  personalBests: PersonalBestRecord[];
  milestones: MilestoneItem[];
  monthlySummary: MonthlyAchievementStat[];
}
