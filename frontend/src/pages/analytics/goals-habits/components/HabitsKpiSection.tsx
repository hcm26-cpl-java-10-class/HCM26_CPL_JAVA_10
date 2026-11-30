import React from "react";
import { Clock, Target, CheckCircle2, CalendarDays, Flame, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { GoalsAndHabitsData } from "../types";
import { formatMinutesToHoursMinutes } from "../utils";

interface HabitsKpiSectionProps {
  kpi: GoalsAndHabitsData["kpi"];
}

export const HabitsKpiSection: React.FC<HabitsKpiSectionProps> = ({ kpi }) => {
  const goalAchieved = kpi.studyGoalAchievement >= 100;
  const clampedPct = Math.min(100, Math.max(0, kpi.studyGoalAchievement));

  return (
    <section aria-label="Goals and Habits KPI Overview" className="space-y-4">
      {/* Hàng 1 — Thời lượng & Mục tiêu (Grid 4 cột) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* 1. Total Recorded Study Time */}
        <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-4 shadow-xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400">
            <span>Total Recorded Study Time</span>
            <Clock className="size-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {formatMinutesToHoursMinutes(kpi.totalRecordedMinutes)}
          </div>
        </div>

        {/* 2. Planned Study Time */}
        <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-4 shadow-xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400">
            <span>Planned Study Time</span>
            <Target className="size-4 text-gray-400" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {formatMinutesToHoursMinutes(kpi.plannedStudyMinutes)}
          </div>
        </div>

        {/* 3. Study Goal Achievement */}
        <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-4 shadow-xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400">
            <span>Study Goal Achievement</span>
            <Badge
              variant="secondary"
              className={
                goalAchieved
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px]"
                  : "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 text-[11px]"
              }
            >
              {goalAchieved ? "On Target" : "In Progress"}
            </Badge>
          </div>
          <div className="space-y-1.5">
            <div
              className={`text-2xl font-bold tracking-tight ${
                goalAchieved
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-blue-600 dark:text-blue-400"
              }`}
            >
              {kpi.studyGoalAchievement}%
            </div>
            <div className="h-1.5 w-full rounded-full bg-gray-100 dark:bg-zinc-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  goalAchieved ? "bg-emerald-500" : "bg-blue-600"
                }`}
                style={{ width: `${clampedPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* 4. Completed Personal Objectives */}
        <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-4 shadow-xs flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between text-xs font-medium text-gray-500 dark:text-gray-400">
            <span>Completed Personal Objectives</span>
            <CheckCircle2 className="size-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            {kpi.completedPersonalObjectives}{" "}
            <span className="text-sm font-medium text-muted-foreground">
              / {kpi.totalPersonalObjectives}
            </span>
          </div>
        </div>
      </div>

      {/* Hàng 2 — Thói quen & Sự kiên trì (Grid 3 cột) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 5. Active Learning Days */}
        <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-4 shadow-xs flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Active Learning Days
            </span>
            <div className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100 mt-1">
              {kpi.activeLearningDays} days
            </div>
          </div>
          <div className="size-10 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <CalendarDays className="size-5" />
          </div>
        </div>

        {/* 6. Current Learning Streak */}
        <div className="bg-white dark:bg-card rounded-xl border border-amber-200/80 dark:border-amber-900/50 p-4 shadow-xs flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Current Learning Streak
            </span>
            <div className="text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400 mt-1">
              {kpi.currentStreak} days
            </div>
          </div>
          <div className="size-10 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-500 flex items-center justify-center shrink-0">
            <Flame className="size-5" />
          </div>
        </div>

        {/* 7. Longest Learning Streak */}
        <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-4 shadow-xs flex items-center justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Longest Learning Streak
            </span>
            <div className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100 mt-1">
              {kpi.longestStreak} days
            </div>
          </div>
          <div className="size-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <Trophy className="size-5" />
          </div>
        </div>
      </div>
    </section>
  );
};
