import React from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts";
import type { LearningPerformanceData } from "../types";

interface AssessmentSectionProps {
  assessment?: LearningPerformanceData["assessment"];
}

export const AssessmentSection: React.FC<AssessmentSectionProps> = ({ assessment }) => {
  if (!assessment || !assessment.hasReliableData) {
    return null;
  }

  return (
    <section
      aria-label="Assessment Performance"
      className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-5 shadow-xs"
    >
      <div className="mb-4">
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Assessment Performance
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Summary of your quiz and exam attempts over time.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column (4/12): 3 Metric Cards */}
        <div className="lg:col-span-4 flex flex-col justify-between gap-3">
          <div className="rounded-lg border border-gray-100 dark:border-border bg-gray-50/60 dark:bg-zinc-900/40 p-4">
            <span className="text-xs font-medium text-muted-foreground">
              Total Assessment Attempts
            </span>
            <p className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">
              {assessment.totalAttempts}
            </p>
          </div>

          <div className="rounded-lg border border-gray-100 dark:border-border bg-gray-50/60 dark:bg-zinc-900/40 p-4">
            <span className="text-xs font-medium text-muted-foreground">
              Passed Assessments
            </span>
            <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {assessment.passedAssessments}
            </p>
          </div>

          <div className="rounded-lg border border-gray-100 dark:border-border bg-gray-50/60 dark:bg-zinc-900/40 p-4">
            <span className="text-xs font-medium text-muted-foreground">
              Average Score
            </span>
            <p className="text-2xl font-bold text-blue-600 dark:text-blue-400 mt-1">
              {assessment.averageScore}%
            </p>
          </div>
        </div>

        {/* Right Column (8/12): Assessment Score Trends Line Chart */}
        <div className="lg:col-span-8 flex flex-col">
          <h3 className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-3">
            Assessment Score Trends
          </h3>
          <div className="flex-1 min-h-60 w-full">
            <ResponsiveContainer width="100%" height={240}>
              <LineChart
                data={assessment.scoreTrends}
                margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis
                  dataKey="attemptDate"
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
                  formatter={(value: unknown, _name: unknown, item: { payload?: { examTitle?: string } }) => [
                    `${value}%`,
                    item?.payload?.examTitle || "Score",
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="score"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: "#10b981" }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
};
