import type { GitDeveloperActivityRow, GitDeveloperOrder } from "@/api/features/workspace-git.api";

/** WS-GH-03: regular plus merge commits, the default developer ranking. */
export function totalCommits(row: GitDeveloperActivityRow) {
  return row.commits + (row.mergeCommits ?? 0);
}

/** Sort the full authorized report before its developer table is paginated. */
export function orderDevelopers(rows: GitDeveloperActivityRow[], order: GitDeveloperOrder) {
  if (order !== "VIOLATING_COMMITS") return rows;
  return [...rows].sort((left, right) => (right.violatingCommits ?? 0) - (left.violatingCommits ?? 0)
    || totalCommits(right) - totalCommits(left) || right.mergedPullRequests - left.mergedPullRequests
    || Number(left.unmapped) - Number(right.unmapped)
    || (left.name.toLowerCase() < right.name.toLowerCase() ? -1 : left.name.toLowerCase() > right.name.toLowerCase() ? 1 : 0));
}

/** WS-GH-03: categorical slots of the report charts (`--gh-cat-*` in index.css, validated per mode). */
export const REPORT_COLORS = {
  blue: "var(--gh-cat-blue)", orange: "var(--gh-cat-orange)", aqua: "var(--gh-cat-aqua)",
  yellow: "var(--gh-cat-yellow)", violet: "var(--gh-cat-violet)",
} as const;
