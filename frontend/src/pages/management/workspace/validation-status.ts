import type { GitCommitValidationStatus, GitDevelopmentRuleType } from "@/api/features/workspace-git.api";
import type { InsightTone } from "./insight-tones";

/**
 * WS-GH-03: one presentation of rule validation results for Compliance, the commit detail sheet and the
 * Rules view. Colours carry state only and always come with the label (never colour alone); each has a
 * dark-mode step.
 */
export const VALIDATION_STATUS: Record<GitCommitValidationStatus, { label: string; className: string; violation: boolean; tone: InsightTone }> = {
  PASSED: { tone: "emerald", label: "Passed", violation: false,
    className: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300" },
  FAILED: { tone: "rose", label: "Failed", violation: true,
    className: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300" },
  MISSING: { tone: "amber", label: "Missing task ID", violation: true,
    className: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300" },
  INVALID: { tone: "amber", label: "Invalid task ID", violation: true,
    className: "border-orange-200 bg-orange-50 text-orange-800 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-300" },
  OUTSIDE_PROJECT: { tone: "violet", label: "Outside project", violation: true,
    className: "border-purple-200 bg-purple-50 text-purple-800 dark:border-purple-900 dark:bg-purple-950/40 dark:text-purple-300" },
  NOT_EVALUATED: { tone: "slate", label: "Not evaluated", violation: false,
    className: "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300" },
};

/** Hue of each rule: commit messages (sky) and task links (indigo). */
export const RULE_TONE: Record<GitDevelopmentRuleType, InsightTone> = {
  CONVENTIONAL_COMMIT: "sky",
  TASK_ID: "indigo",
};

export const RULE_LABEL: Record<GitDevelopmentRuleType, string> = {
  CONVENTIONAL_COMMIT: "Conventional commit",
  TASK_ID: "Task ID",
};

/** Task ID results a manager can fix by linking the commit to a task. */
export const LINKABLE_STATUSES: readonly GitCommitValidationStatus[] = ["MISSING", "INVALID", "OUTSIDE_PROJECT"];

/** Neutral tone for an unmapped reason (free text from the server). */
export const REASON_CLASS = "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300";

/** Server message of a failed request, else `fallback`. */
export function errorMessage(error: unknown, fallback: string) {
  const response = (error as { response?: { data?: { message?: string } } })?.response;
  return response?.data?.message ?? (error instanceof Error ? error.message : fallback);
}
