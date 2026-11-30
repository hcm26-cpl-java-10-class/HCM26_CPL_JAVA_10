import React, { useMemo } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
} from "recharts";
import { BarChart3, Sparkles } from "lucide-react";
import type { MonthlyAchievementStat } from "../types";

interface MonthlySummarySectionProps {
  monthlySummary: MonthlyAchievementStat[];
}

const MONTH_FULL_NAMES: Record<string, string> = {
  Jan: "January",
  Feb: "February",
  Mar: "March",
  Apr: "April",
  May: "May",
  Jun: "June",
  Jul: "July",
  Aug: "August",
  Sep: "September",
  Oct: "October",
  Nov: "November",
  Dec: "December",
};

function toShortMonth(monthLabel: string): string {
  return monthLabel.split(" ")[0] ?? monthLabel;
}

function toFullMonthLabel(monthLabel: string): string {
  const [abbr, year] = monthLabel.split(" ");
  const fullMonth = (abbr && MONTH_FULL_NAMES[abbr]) || abbr || monthLabel;
  return year ? `${fullMonth} ${year}` : fullMonth;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: MonthlyAchievementStat & { shortLabel: string } }>;
}

const MonthlyTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  const count = item.unlockedCount;

  return (
    <div className="rounded-lg border border-gray-200 dark:border-border bg-white dark:bg-zinc-900 p-3 shadow-md text-xs space-y-1">
      <p className="font-semibold text-gray-900 dark:text-gray-100">
        {toFullMonthLabel(item.monthLabel)}
      </p>
      <p className="text-muted-foreground">
        Unlocked:{" "}
        <span className="font-bold text-blue-600 dark:text-blue-400">
          {count} {count === 1 ? "milestone" : "milestones"}
        </span>
      </p>
    </div>
  );
};

export const MonthlySummarySection: React.FC<MonthlySummarySectionProps> = ({
  monthlySummary,
}) => {
  const chartData = useMemo(
    () =>
      monthlySummary.map((item) => ({
        ...item,
        shortLabel: toShortMonth(item.monthLabel),
      })),
    [monthlySummary],
  );

  const topMonth = useMemo(() => {
    if (monthlySummary.length === 0) return null;
    return monthlySummary.reduce((best, current) =>
      current.unlockedCount > best.unlockedCount ? current : best,
    );
  }, [monthlySummary]);

  const maxCount = topMonth?.unlockedCount ?? 0;

  return (
    <section
      aria-label="Monthly Achievement Summary"
      className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-5 shadow-xs flex flex-col justify-between gap-4"
    >
      <div>
        <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
          Monthly Achievement Summary
        </h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          Total milestones unlocked each month throughout the year.
        </p>
      </div>

      <div className="h-64 w-full">
        {chartData.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 dark:border-border bg-gray-50/50 dark:bg-zinc-900/30 text-center px-4">
            <BarChart3 className="size-8 text-gray-400 mb-2" />
            <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
              No monthly milestone data available yet.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
              <XAxis
                dataKey="shortLabel"
                tick={{ fontSize: 12, fill: "#6b7280" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 12, fill: "#6b7280" }}
                axisLine={false}
                tickLine={false}
              />
              <RechartsTooltip content={<MonthlyTooltip />} />
              <Bar
                dataKey="unlockedCount"
                name="Milestones Unlocked"
                radius={[6, 6, 0, 0]}
                maxBarSize={40}
              >
                {chartData.map((entry) => (
                  <Cell
                    key={entry.monthLabel}
                    fill={
                      maxCount > 0 && entry.unlockedCount === maxCount
                        ? "#f59e0b" // amber-500 for peak month
                        : "#2563eb" // blue-600
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {topMonth && topMonth.unlockedCount > 0 && (
        <div className="rounded-lg border border-amber-200/70 dark:border-amber-900/40 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 flex items-center gap-2.5 text-xs">
          <div className="size-7 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
            <Sparkles className="size-4" />
          </div>
          <p className="text-gray-700 dark:text-gray-200">
            Most productive month:{" "}
            <span className="font-bold text-gray-900 dark:text-gray-100">
              {toFullMonthLabel(topMonth.monthLabel)}
            </span>{" "}
            with{" "}
            <span className="font-bold text-amber-700 dark:text-amber-400">
              {topMonth.unlockedCount}{" "}
              {topMonth.unlockedCount === 1 ? "milestone" : "milestones"} unlocked
            </span>
          </p>
        </div>
      )}
    </section>
  );
};
