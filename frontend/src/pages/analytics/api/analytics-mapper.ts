import api from "@/api/axios";
import type {
  GoalsHabitsDashboardData,
  PerformanceDashboardData,
} from "@/pages/management/learning/reports/dashboard-api";
import type { LearningPerformanceData } from "../learning-performance/types";
import type { GoalsAndHabitsData, StudyPeriodComparison } from "../goals-habits/types";
import type { LearningMilestonesData } from "../milestones/types";

export async function getRealLearningPerformanceData(
  signal?: AbortSignal
): Promise<LearningPerformanceData> {
  const res = (
    await api.get<PerformanceDashboardData>("/learning/me/reports/performance", { signal })
  ).data;
  const overview = res.overview;

  const courses: LearningPerformanceData["courses"] = (res.courses ?? []).map((c: any) => {
    const progress = Math.round(c.percent ?? 0);
    const completionStatus: "Completed" | "In Progress" | "Not Started" =
      progress >= 100 ? "Completed" : progress > 0 ? "In Progress" : "Not Started";
    const enrollmentStatus: "Active" | "Completed" | "Expired" =
      c.status?.toUpperCase() === "COMPLETED" || progress >= 100
        ? "Completed"
        : c.status?.toUpperCase() === "EXPIRED"
        ? "Expired"
        : "Active";

    return {
      id: String(c.id),
      name: c.name ?? "Untitled course",
      progress,
      enrollmentStatus,
      completionStatus,
      hasAccess: c.accessible !== false,
    };
  });

  const roadmap: LearningPerformanceData["roadmap"] = res.roadmap
    ? {
        careerGoal: res.roadmap.goal || res.roadmap.title || "Learning Roadmap",
        version: res.roadmap.revision ? `1.${res.roadmap.revision}` : "1.0",
        generatedDate: res.roadmap.generatedAt
          ? new Date(res.roadmap.generatedAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })
          : "N/A",
        totalPhases: res.roadmap.phases.length,
        completedPhases: res.roadmap.completedPhases,
        phaseCompletionPercentage: Math.round(res.roadmap.completionRate ?? 0),
        phases: res.roadmap.phases.map((p: any, idx: number) => {
          const st = p.status?.toUpperCase();
          const status: "Completed" | "Current" | "Upcoming" =
            st === "COMPLETED" ? "Completed" : st === "IN_PROGRESS" || st === "CURRENT" ? "Current" : "Upcoming";
          return {
            id: `phase-${idx + 1}`,
            name: p.title,
            status,
          };
        }),
      }
    : null;

  const scores = res.assessments?.scores ?? [];
  const assessment: LearningPerformanceData["assessment"] =
    res.assessments && res.assessments.results > 0
      ? {
          hasReliableData: true,
          totalAttempts: res.assessments.results,
          passedAssessments: scores.filter((s: any) => s.percent >= 50).length,
          averageScore: Math.round((res.assessments.averagePercent ?? 0) * 10) / 10,
          scoreTrends: scores.map((s: any) => ({
            attemptDate: s.submittedAt
              ? new Date(s.submittedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
              : "",
            examTitle: s.title,
            score: Math.round(s.percent),
          })),
        }
      : null;

  return {
    kpi: {
      totalEnrolled: overview?.enrolled ?? 0,
      completedCourses: overview?.completed ?? 0,
      inProgressCourses: overview?.inProgress ?? 0,
      notStartedCourses: overview?.notStarted ?? 0,
      averageCourseProgress: Math.round(overview?.averageProgress ?? 0),
      courseCompletionRate: Math.round(overview?.completionRate ?? 0),
    },
    progressOverTime: res.progressOverTime ?? { daily: [], weekly: [], monthly: [] },
    courses,
    roadmap,
    assessment,
  };
}

export async function getRealGoalsAndHabitsData(
  signal?: AbortSignal
): Promise<GoalsAndHabitsData> {
  const res = (
    await api.get<GoalsHabitsDashboardData>("/learning/me/reports/goals-habits", { signal })
  ).data;

  const study = res.study;
  const totalRecordedMinutes = Math.round((study?.actualSeconds ?? 0) / 60);
  const plannedStudyMinutes = Math.round((study?.plannedSeconds ?? 0) / 60);
  const studyGoalAchievement =
    study?.achievement !== null && study?.achievement !== undefined
      ? Math.round(study.achievement)
      : plannedStudyMinutes > 0
      ? Math.round((totalRecordedMinutes / plannedStudyMinutes) * 100)
      : 0;

  const weekly: StudyPeriodComparison[] = (study?.weeks ?? []).map((w: any, idx: number, arr: any[]) => {
    const plannedHours = Math.round(((w.plannedSeconds ?? 0) / 3600) * 100) / 100;
    const actualHours = Math.round(((w.actualSeconds ?? 0) / 3600) * 100) / 100;
    const remainingHours = Math.max(0, Math.round((plannedHours - actualHours) * 100) / 100);
    const achievementPercentage =
      plannedHours > 0 ? Math.round((actualHours / plannedHours) * 1000) / 10 : 0;

    return {
      periodLabel: w.start,
      historicalPlannedHours: plannedHours,
      actualHours,
      remainingHours,
      achievementPercentage,
      isCurrentPeriod: idx === arr.length - 1,
    };
  });

  return {
    kpi: {
      totalRecordedMinutes,
      plannedStudyMinutes,
      studyGoalAchievement,
      activeLearningDays: study?.activeDays ?? 0,
      currentStreak: study?.currentStreak ?? 0,
      longestStreak: study?.longestStreak ?? 0,
      completedPersonalObjectives: res.objectives?.completed ?? 0,
      totalPersonalObjectives: res.objectives?.total ?? 0,
    },
    studyTimeComparison: {
      weekly,
      monthly: [],
    },
  };
}

export async function getRealLearningMilestonesData(
  signal?: AbortSignal
): Promise<LearningMilestonesData> {
  const res = await api.get<LearningMilestonesData>("/learning/me/reports/milestones", {
    signal,
  });
  return {
    personalBests: res.data?.personalBests ?? [],
    milestones: res.data?.milestones ?? [],
    monthlySummary: res.data?.monthlySummary ?? [],
  };
}
