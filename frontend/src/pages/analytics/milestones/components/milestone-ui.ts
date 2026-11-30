import { BookOpenCheck, Clock, Compass, Flame, type LucideIcon } from "lucide-react";
import type { MilestoneCategory } from "../types";

export interface CategoryStyle {
  label: string;
  icon: LucideIcon;
  iconBgClass: string;
  iconTextClass: string;
  cardBorderClass: string;
  badgeClass: string;
}

export const MILESTONE_CATEGORY_STYLES: Record<MilestoneCategory, CategoryStyle> = {
  COURSE: {
    label: "Course",
    icon: BookOpenCheck,
    iconBgClass: "bg-blue-50 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/60",
    iconTextClass: "text-blue-600 dark:text-blue-400",
    cardBorderClass: "border-blue-200/80 dark:border-blue-900/50",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/60",
  },
  STUDY_TIME: {
    label: "Study Time",
    icon: Clock,
    iconBgClass: "bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/60",
    iconTextClass: "text-teal-600 dark:text-teal-400",
    cardBorderClass: "border-teal-200/80 dark:border-teal-900/50",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/60",
  },
  STREAK: {
    label: "Streak",
    icon: Flame,
    iconBgClass: "bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/60",
    iconTextClass: "text-amber-600 dark:text-amber-400",
    cardBorderClass: "border-amber-200/80 dark:border-amber-900/50",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60",
  },
  ROADMAP: {
    label: "Roadmap",
    icon: Compass,
    iconBgClass: "bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60",
    iconTextClass: "text-emerald-600 dark:text-emerald-400",
    cardBorderClass: "border-emerald-200/80 dark:border-emerald-900/50",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60",
  },
};
