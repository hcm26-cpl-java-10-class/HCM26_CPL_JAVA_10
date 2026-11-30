import React from "react";
import { Award, BookOpenCheck, Clock, Crown, Flame, Medal, type LucideIcon } from "lucide-react";
import type { PersonalBestRecord } from "../types";

interface PersonalBestsSectionProps {
  records: PersonalBestRecord[];
}

const RECORD_VISUALS: Record<
  PersonalBestRecord["iconType"],
  {
    icon: LucideIcon;
    accentIcon: LucideIcon;
    iconWrapperClass: string;
    valueClass: string;
    borderAccentClass: string;
  }
> = {
  streak: {
    icon: Flame,
    accentIcon: Crown,
    iconWrapperClass: "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400",
    valueClass: "text-amber-600 dark:text-amber-400",
    borderAccentClass: "border-amber-200/70 dark:border-amber-900/40",
  },
  time: {
    icon: Clock,
    accentIcon: Medal,
    iconWrapperClass: "bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400",
    valueClass: "text-gray-900 dark:text-gray-100",
    borderAccentClass: "border-gray-200 dark:border-border",
  },
  lessons: {
    icon: BookOpenCheck,
    accentIcon: Award,
    iconWrapperClass: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400",
    valueClass: "text-emerald-600 dark:text-emerald-400",
    borderAccentClass: "border-gray-200 dark:border-border",
  },
  score: {
    icon: Medal,
    accentIcon: Crown,
    iconWrapperClass: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400",
    valueClass: "text-indigo-600 dark:text-indigo-400",
    borderAccentClass: "border-gray-200 dark:border-border",
  },
};

export const PersonalBestsSection: React.FC<PersonalBestsSectionProps> = ({ records }) => {
  return (
    <section aria-label="Personal Best Records" className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
            Personal Best Records
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Your highest all-time learning achievements across courses, streaks, and assessments.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {records.map((record) => {
          const visual = RECORD_VISUALS[record.iconType];
          const MainIcon = visual.icon;
          const AccentIcon = visual.accentIcon;

          return (
            <div
              key={record.id}
              className={`bg-white dark:bg-card rounded-xl border ${visual.borderAccentClass} p-4 shadow-xs flex flex-col justify-between gap-3`}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-xs font-medium text-gray-500 dark:text-gray-400 leading-snug">
                  {record.label}
                </span>
                <div
                  className={`size-9 rounded-lg flex items-center justify-center shrink-0 ${visual.iconWrapperClass}`}
                >
                  <MainIcon className="size-4.5" />
                </div>
              </div>

              <div>
                <div className={`text-2xl font-bold tracking-tight ${visual.valueClass}`}>
                  {record.value}
                </div>
                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <AccentIcon className="size-3.5 shrink-0 text-amber-500" />
                  <span className="truncate" title={record.achievedContext}>
                    {record.achievedContext}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
