import React, { useMemo, useState } from "react";
import { Award, CheckCircle2, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { MilestoneItem } from "../types";
import { MILESTONE_CATEGORY_STYLES } from "./milestone-ui";

interface MilestoneShowcaseSectionProps {
  milestones: MilestoneItem[];
}

type StatusFilter = "All" | "Unlocked" | "In Progress";

export const MilestoneShowcaseSection: React.FC<MilestoneShowcaseSectionProps> = ({
  milestones,
}) => {
  const [filter, setFilter] = useState<StatusFilter>("All");

  const unlockedCount = useMemo(
    () => milestones.filter((item) => item.isUnlocked).length,
    [milestones],
  );

  const filteredMilestones = useMemo(() => {
    if (filter === "Unlocked") {
      return milestones.filter((item) => item.isUnlocked);
    }
    if (filter === "In Progress") {
      return milestones.filter((item) => !item.isUnlocked);
    }
    return milestones;
  }, [milestones, filter]);

  return (
    <section
      aria-label="Milestones and Badges"
      className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-5 shadow-xs space-y-5"
    >
      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
              Milestones & Badges
            </h2>
            <Badge
              variant="secondary"
              className="bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60 text-xs font-semibold"
            >
              <Award className="size-3.5 mr-1" />
              {unlockedCount} / {milestones.length} Unlocked
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Unlocked badges remain permanently in your collection, even if an active streak resets.
          </p>
        </div>

        {/* Status Quick Filter */}
        <div
          role="group"
          aria-label="Filter milestones by status"
          className="inline-flex rounded-lg bg-gray-100 dark:bg-zinc-900 p-1 self-start sm:self-auto"
        >
          {(["All", "Unlocked", "In Progress"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                filter === status
                  ? "bg-white dark:bg-zinc-800 text-gray-900 dark:text-gray-100 shadow-xs"
                  : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-200"
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Milestone Grid */}
      {filteredMilestones.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-200 dark:border-border bg-gray-50/50 dark:bg-zinc-900/30 p-8 text-center text-sm text-muted-foreground">
          No milestones match the selected status filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {filteredMilestones.map((milestone) => {
            const style = MILESTONE_CATEGORY_STYLES[milestone.category];
            const CategoryIcon = style.icon;
            const current = milestone.currentProgress ?? 0;
            const target = milestone.targetValue ?? 0;
            const progressPct =
              target > 0 ? Math.min(100, Math.max(0, Math.round((current / target) * 100))) : 0;

            if (milestone.isUnlocked) {
              return (
                <article
                  key={milestone.id}
                  className={`rounded-xl border ${style.cardBorderClass} bg-white dark:bg-card p-4 shadow-xs flex flex-col justify-between gap-3 transition-shadow hover:shadow-sm`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`size-11 rounded-xl flex items-center justify-center shrink-0 ${style.iconBgClass} ${style.iconTextClass}`}
                      >
                        <CategoryIcon className="size-5" />
                      </div>
                      <Badge variant="outline" className={`text-[11px] font-medium ${style.badgeClass}`}>
                        {style.label}
                      </Badge>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100 leading-snug">
                        {milestone.title}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        {milestone.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-gray-100 dark:border-border flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="size-3.5 shrink-0" />
                    <span>Unlocked on {milestone.unlockedDate ?? "N/A"}</span>
                  </div>
                </article>
              );
            }

            return (
              <article
                key={milestone.id}
                className="rounded-xl border border-dashed border-gray-200 dark:border-border bg-gray-50/70 dark:bg-zinc-900/30 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className={`size-11 rounded-xl flex items-center justify-center shrink-0 grayscale opacity-60 ${style.iconBgClass} ${style.iconTextClass}`}
                    >
                      <CategoryIcon className="size-5" />
                    </div>
                    <Badge
                      variant="outline"
                      className="text-[11px] font-medium bg-gray-100 text-gray-600 border-gray-200 dark:bg-zinc-800 dark:text-gray-400 dark:border-zinc-700"
                    >
                      <Lock className="size-3 mr-1" />
                      In Progress
                    </Badge>
                  </div>

                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200 leading-snug">
                      {milestone.title}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                      {milestone.description}
                    </p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-gray-200/70 dark:border-zinc-800 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-gray-600 dark:text-gray-300">
                      {current} / {target} {milestone.unit ?? ""}
                    </span>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">
                      {progressPct}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-gray-200 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
