import React, { useState } from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { BarChart3 } from "lucide-react";
import type { LearningPerformanceData } from "../types";

interface CourseAnalyticsSectionProps {
  kpi: LearningPerformanceData["kpi"];
  progressOverTime: LearningPerformanceData["progressOverTime"];
}

type Timeframe = "daily" | "weekly" | "monthly";

export const CourseAnalyticsSection: React.FC<CourseAnalyticsSectionProps> = ({
  kpi,
  progressOverTime,
}) => {
  const [timeframe, setTimeframe] = useState<Timeframe>("daily");

  const total = kpi.totalEnrolled || 1;
  const statusData = [
    {
      name: "Completed",
      value: kpi.completedCourses,
      pct: Math.round((kpi.completedCourses / total) * 100),
      color: "#10b981", // emerald-500
      dotClass: "bg-emerald-500",
    },
    {
      name: "In Progress",
      value: kpi.inProgressCourses,
      pct: Math.round((kpi.inProgressCourses / total) * 100),
      color: "#2563eb", // blue-600
      dotClass: "bg-blue-600",
    },
    {
      name: "Not Started",
      value: kpi.notStartedCourses,
      pct: Math.round((kpi.notStartedCourses / total) * 100),
      color: "#9ca3af", // gray-400
      dotClass: "bg-gray-400",
    },
  ];

  const timeSeries = progressOverTime[timeframe] ?? [];
  const hasHistoricalData = timeSeries.length > 0;

  return (
    <section aria-label="Course Analytics" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column (4/12): Course Status Distribution */}
      <div className="lg:col-span-4 bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-5 shadow-xs flex flex-col">
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Course Status Distribution
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5 mb-4">
          Breakdown of your enrolled courses by completion status.
        </p>

        <div className="relative h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={statusData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={58}
                outerRadius={82}
                paddingAngle={3}
                stroke="none"
              >
                {statusData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              <RechartsTooltip
                formatter={(value: unknown, name: unknown) => [`${value} courses`, String(name)]}
              />
            </PieChart>
          </ResponsiveContainer>

          {/* Center Label */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-gray-900 dark:text-gray-100 leading-none">
              {kpi.totalEnrolled}
            </span>
            <span className="text-[11px] font-medium text-muted-foreground mt-1">
              Total Courses
            </span>
          </div>
        </div>

        {/* Legend with count and percentage */}
        <div className="mt-4 space-y-2 border-t border-gray-100 dark:border-border pt-4">
          {statusData.map((item) => (
            <div key={item.name} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className={`size-2.5 rounded-full ${item.dotClass}`} />
                <span className="font-medium text-gray-700 dark:text-gray-300">{item.name}</span>
              </div>
              <span className="font-semibold text-gray-900 dark:text-gray-100">
                {item.value} ({item.pct}%)
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Column (8/12): Learning Progress Over Time */}
      <div className="lg:col-span-8 bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-5 shadow-xs flex flex-col">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              Learning Progress Over Time
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Cumulative progress based on completed lesson timestamps.
            </p>
          </div>

          {/* Segmented Control: Daily | Weekly | Monthly */}
          <div
            role="group"
            aria-label="Timeframe selector"
            className="inline-flex rounded-lg bg-gray-100 dark:bg-zinc-900 p-1 self-start sm:self-auto"
          >
            {(["daily", "weekly", "monthly"] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                  timeframe === tf
                    ? "bg-white dark:bg-zinc-800 text-gray-900 dark:text-gray-100 shadow-xs"
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-h-64 w-full">
          {!hasHistoricalData ? (
            <div className="h-64 flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 dark:border-border bg-gray-50/50 dark:bg-zinc-900/30 text-center px-4">
              <BarChart3 className="size-8 text-gray-400 mb-2" />
              <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                No historical progress data recorded for this period.
              </p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={timeSeries} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="progressGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12, fill: "#6b7280" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 12, fill: "#6b7280" }}
                  axisLine={false}
                  tickLine={false}
                />
                <RechartsTooltip
                  formatter={(value: unknown) => [`${value}%`, "Progress"]}
                />
                <Area
                  type="monotone"
                  dataKey="progress"
                  stroke="#2563eb"
                  strokeWidth={2.5}
                  fill="url(#progressGradient)"
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </section>
  );
};
