import React, { useMemo, useState } from "react";
import { Calendar, ChevronDown, ChevronUp, History } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { MilestoneItem } from "../types";
import { MILESTONE_CATEGORY_STYLES } from "./milestone-ui";

interface AchievementTimelineSectionProps {
  milestones: MilestoneItem[];
}

const INITIAL_VISIBLE_COUNT = 4;

function parseUnlockedTimestamp(dateStr?: string): number {
  if (!dateStr) return 0;
  const parsed = Date.parse(dateStr);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export const AchievementTimelineSection: React.FC<AchievementTimelineSectionProps> = ({
  milestones,
}) => {
  const [showAll, setShowAll] = useState(false);

  const unlockedHistory = useMemo(
    () =>
      milestones
        .filter((item) => item.isUnlocked)
        .slice()
        .sort((a, b) => parseUnlockedTimestamp(b.unlockedDate) - parseUnlockedTimestamp(a.unlockedDate)),
    [milestones],
  );

  const hasMore = unlockedHistory.length > INITIAL_VISIBLE_COUNT;
  const visibleItems = showAll ? unlockedHistory : unlockedHistory.slice(0, INITIAL_VISIBLE_COUNT);

  return (
    <section
      aria-label="Achievement Timeline and Milestone History"
      className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-5 shadow-xs flex flex-col justify-between gap-5"
    >
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              Achievement Timeline & Milestone History
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Chronological record of your unlocked achievements, newest first.
            </p>
          </div>
          <Badge
            variant="secondary"
            className="bg-gray-100 text-gray-700 dark:bg-zinc-800 dark:text-gray-300 text-xs shrink-0"
          >
            {unlockedHistory.length} Unlocked
          </Badge>
        </div>

        {visibleItems.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gray-200 dark:border-border bg-gray-50/50 dark:bg-zinc-900/30 p-8 flex flex-col items-center justify-center text-center gap-2">
            <History className="size-7 text-gray-400" />
            <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
              No unlocked milestones yet.
            </p>
            <p className="text-xs text-muted-foreground">
              Complete lessons, courses, or study streaks to build your timeline.
            </p>
          </div>
        ) : (
          <ol className="relative space-y-5 before:absolute before:left-4 before:top-2 before:bottom-2 before:w-0.5 before:bg-gray-200 dark:before:bg-zinc-800">
            {visibleItems.map((item) => {
              const style = MILESTONE_CATEGORY_STYLES[item.category];
              const CategoryIcon = style.icon;

              return (
                <li key={item.id} className="relative pl-11">
                  {/* Small icon badge on the vertical axis */}
                  <span
                    className={`absolute left-0 top-0.5 size-8 rounded-full flex items-center justify-center ring-4 ring-white dark:ring-card ${style.iconBgClass} ${style.iconTextClass}`}
                  >
                    <CategoryIcon className="size-4" />
                  </span>

                  <div className="rounded-lg border border-gray-100 dark:border-border bg-gray-50/60 dark:bg-zinc-900/40 p-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <Calendar className="size-3.5 text-gray-400" />
                        {item.unlockedDate ?? "N/A"}
                      </span>
                      <Badge variant="outline" className={`text-[10px] font-medium ${style.badgeClass}`}>
                        {style.label}
                      </Badge>
                    </div>

                    <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                      {item.title}
                    </h3>

                    <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                      {item.unlockedContext ?? item.description}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {hasMore && (
        <div className="pt-2 border-t border-gray-100 dark:border-border flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowAll((prev) => !prev)}
            className="text-xs cursor-pointer"
          >
            {showAll ? (
              <>
                Show Less
                <ChevronUp className="size-3.5 ml-1.5" />
              </>
            ) : (
              <>
                View All History ({unlockedHistory.length})
                <ChevronDown className="size-3.5 ml-1.5" />
              </>
            )}
          </Button>
        </div>
      )}
    </section>
  );
};
