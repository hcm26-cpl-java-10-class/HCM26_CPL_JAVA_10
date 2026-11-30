import React, { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
  Legend,
} from "recharts";
import { CheckCircle2, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { GoalsAndHabitsData, StudyPeriodComparison } from "../types";
import { formatHoursToHoursMinutes } from "../utils";

interface PlannedVsActualChartSectionProps {
  studyTimeComparison: GoalsAndHabitsData["studyTimeComparison"];
}

type PeriodMode = "weekly" | "monthly";

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: StudyPeriodComparison }>;
}

const PeriodTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  const achieved = item.actualHours >= item.historicalPlannedHours;

  return (
    <div className="rounded-lg border border-gray-200 dark:border-border bg-white dark:bg-zinc-900 p-3 shadow-md text-xs space-y-1.5">
      <p className="font-semibold text-gray-900 dark:text-gray-100">{item.periodLabel}</p>
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">Planned:</span>
        <span className="font-medium text-gray-800 dark:text-gray-200">
          {formatHoursToHoursMinutes(item.historicalPlannedHours)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">Actual:</span>
        <span
          className={`font-semibold ${
            achieved ? "text-emerald-600 dark:text-emerald-400" : "text-blue-600 dark:text-blue-400"
          }`}
        >
          {formatHoursToHoursMinutes(item.actualHours)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-muted-foreground">Remaining:</span>
        <span className="font-medium text-gray-800 dark:text-gray-200">
          {formatHoursToHoursMinutes(item.remainingHours)}
        </span>
      </div>
      <div className="pt-1 border-t border-gray-100 dark:border-zinc-800 flex items-center justify-between gap-4">
        <span className="text-muted-foreground">Achievement:</span>
        <span
          className={`font-bold ${
            achieved ? "text-emerald-600 dark:text-emerald-400" : "text-blue-600 dark:text-blue-400"
          }`}
        >
          {item.achievementPercentage.toFixed(1)}%
        </span>
      </div>
    </div>
  );
};

export const PlannedVsActualChartSection: React.FC<PlannedVsActualChartSectionProps> = ({
  studyTimeComparison,
}) => {
  const [mode, setMode] = useState<PeriodMode>("weekly");
  const data = studyTimeComparison[mode] ?? [];
  const currentPeriod =
    data.find((d) => d.isCurrentPeriod) ?? data[data.length - 1] ?? null;

  const isCurrentAchieved =
    currentPeriod !== null &&
    currentPeriod.actualHours >= currentPeriod.historicalPlannedHours;
  const extraHours = currentPeriod
    ? Math.max(0, currentPeriod.actualHours - currentPeriod.historicalPlannedHours)
    : 0;

  return (
    <section
      aria-label="Planned vs Actual Study Time"
      className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-5 shadow-xs space-y-5"
    >
      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            Planned vs Actual Study Time
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Compare your historical study time commitments against actual recorded hours.
          </p>
        </div>

        {/* Segmented Control: Weekly | Monthly */}
        <div
          role="group"
          aria-label="Period selector"
          className="inline-flex rounded-lg bg-gray-100 dark:bg-zinc-900 p-1 self-start sm:self-auto"
        >
          {(["weekly", "monthly"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setMode(item)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                mode === item
                  ? "bg-white dark:bg-zinc-800 text-gray-900 dark:text-gray-100 shadow-xs"
                  : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Strip for Current Period */}
      {currentPeriod && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-gray-100 dark:border-border bg-gray-50/70 dark:bg-zinc-900/40 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`size-9 rounded-lg flex items-center justify-center ${
                  isCurrentAchieved
                    ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400"
                    : "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400"
                }`}
              >
                {isCurrentAchieved ? (
                  <CheckCircle2 className="size-4" />
                ) : (
                  <Clock className="size-4" />
                )}
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Remaining Study Time ({currentPeriod.periodLabel})
                </p>
                {isCurrentAchieved ? (
                  <Badge className="mt-1 bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Goal Achieved! (+{formatHoursToHoursMinutes(extraHours)})
                  </Badge>
                ) : (
                  <p className="text-sm font-bold text-gray-900 dark:text-gray-100 mt-0.5">
                    {formatHoursToHoursMinutes(currentPeriod.remainingHours)} remaining
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center sm:justify-end gap-3 border-t sm:border-t-0 pt-3 sm:pt-0 border-gray-200 dark:border-zinc-800">
            <div className="sm:text-right">
              <p className="text-xs font-medium text-muted-foreground">
                Achievement Percentage
              </p>
              <p
                className={`text-xl font-bold mt-0.5 ${
                  isCurrentAchieved
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-blue-600 dark:text-blue-400"
                }`}
              >
                {currentPeriod.achievementPercentage.toFixed(1)}%
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Grouped Bar Chart */}
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }} barGap={6}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
            <XAxis
              dataKey="periodLabel"
              tick={{ fontSize: 12, fill: "#6b7280" }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v) => `${v}h`}
              tick={{ fontSize: 12, fill: "#6b7280" }}
              axisLine={false}
              tickLine={false}
            />
            <RechartsTooltip content={<PeriodTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
            />
            <Bar
              dataKey="historicalPlannedHours"
              name="Planned Study Duration"
              fill="#cbd5e1"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
            />
            <Bar
              dataKey="actualHours"
              name="Actual Study Duration"
              fill="#2563eb"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
            >
              {data.map((entry) => (
                <Cell
                  key={entry.periodLabel}
                  fill={
                    entry.actualHours >= entry.historicalPlannedHours
                      ? "#10b981"
                      : "#2563eb"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
