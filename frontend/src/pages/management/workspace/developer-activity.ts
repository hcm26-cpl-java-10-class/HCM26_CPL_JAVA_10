import type { GitDeveloperActivityRow } from "@/api/features/workspace-git.api";

/** WS-GH-03: regular plus merge commits, the column every developer table is sorted by. */
export function totalCommits(row: GitDeveloperActivityRow) {
  return row.commits + (row.mergeCommits ?? 0);
}

/** WS-GH-03: categorical slots of the report charts (`--gh-cat-*` in index.css, validated per mode). */
export const REPORT_COLORS = {
  blue: "var(--gh-cat-blue)", orange: "var(--gh-cat-orange)", aqua: "var(--gh-cat-aqua)",
  yellow: "var(--gh-cat-yellow)", violet: "var(--gh-cat-violet)",
} as const;
