import React from "react";
import { Link, useLocation } from "react-router-dom";
import { BarChart3, Flame, Trophy } from "lucide-react";

export const AnalyticsReportTabs: React.FC = () => {
  const { pathname } = useLocation();
  const isPerformance = pathname === "/analytics/learning-performance" || pathname === "/analytics";
  const isGoalsHabits = pathname === "/analytics/goals-habits";
  const isMilestones = pathname === "/analytics/milestones";

  return (
    <div className="flex items-center gap-1 border-b border-gray-200 dark:border-border overflow-x-auto">
      <Link
        to="/analytics/learning-performance"
        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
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
        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
          isGoalsHabits
            ? "border-blue-600 text-blue-600 dark:text-blue-400"
            : "border-transparent text-muted-foreground hover:text-foreground"
        }`}
      >
        <Flame className="size-4" />
        Goals & Habits
      </Link>
      <Link
        to="/analytics/milestones"
        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
          isMilestones
            ? "border-blue-600 text-blue-600 dark:text-blue-400"
            : "border-transparent text-muted-foreground hover:text-foreground"
        }`}
      >
        <Trophy className="size-4" />
        Milestones
      </Link>
    </div>
  );
};
