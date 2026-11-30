import React from "react";
import { HelpCircle } from "lucide-react";
import type { LearningPerformanceData } from "../types";

interface KpiSectionProps {
  kpi: LearningPerformanceData["kpi"];
}

export const KpiSection: React.FC<KpiSectionProps> = ({ kpi }) => {
  const cards = [
    {
      label: "Total Enrolled Courses",
      value: kpi.totalEnrolled,
      valueClass: "text-gray-900 dark:text-gray-100",
      badgeClass: "bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-zinc-300",
    },
    {
      label: "Completed Courses",
      value: kpi.completedCourses,
      valueClass: "text-emerald-600 dark:text-emerald-400",
      badgeClass: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    },
    {
      label: "Courses In Progress",
      value: kpi.inProgressCourses,
      valueClass: "text-blue-600 dark:text-blue-400",
      badgeClass: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
    },
    {
      label: "Courses Not Started",
      value: kpi.notStartedCourses,
      valueClass: "text-gray-500 dark:text-gray-400",
      badgeClass: "bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-zinc-400",
    },
    {
      label: "Average Course Progress",
      value: `${kpi.averageCourseProgress}%`,
      valueClass: "text-blue-600 dark:text-blue-400",
      tooltip: "Average completion percentage across all enrolled courses",
    },
    {
      label: "Course Completion Rate",
      value: `${kpi.courseCompletionRate}%`,
      valueClass: "text-emerald-600 dark:text-emerald-400",
      tooltip: "Percentage of enrolled courses reaching 100% completion",
    },
  ];

  return (
    <section aria-label="KPI Overview" className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-4 shadow-xs flex flex-col justify-between gap-2"
        >
          <div className="flex items-start justify-between gap-1.5">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 leading-snug">
              {card.label}
            </span>
            {card.tooltip && (
              <span
                title={card.tooltip}
                aria-label={card.tooltip}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 cursor-help shrink-0 mt-0.5"
              >
                <HelpCircle className="size-3.5" />
              </span>
            )}
          </div>
          <div className={`text-2xl font-bold tracking-tight ${card.valueClass}`}>
            {card.value}
          </div>
        </div>
      ))}
    </section>
  );
};
