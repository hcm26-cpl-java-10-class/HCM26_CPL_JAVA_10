import React from "react";
import { Link, useLocation } from "react-router-dom";
import { BarChart3, Flame } from "lucide-react";

export const AnalyticsReportTabs: React.FC = () => {
  const { pathname } = useLocation();
  const isPerformance = pathname === "/analytics/learning-performance";
  const isGoalsHabits = pathname === "/analytics/goals-habits";

  return (
    <div className="flex items-center gap-1 border-b border-gray-200 dark:border-border">
      <Link
        to="/analytics/learning-performance"
        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
          isPerformance
            ? "border-blue-600 text-blue-600 dark:text-blue-400"
            : "border-transparent text-muted-foreground hover:text-foreground"
        }`}
      >
        <BarChart3 className="size-4" />
        Learning Performance
      </Link>
      <Link
        to="/analytics/goals-habits"
        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
          isGoalsHabits
            ? "border-blue-600 text-blue-600 dark:text-blue-400"
            : "border-transparent text-muted-foreground hover:text-foreground"
        }`}
      >
        <Flame className="size-4" />
        Goals & Habits
      </Link>
    </div>
  );
};
