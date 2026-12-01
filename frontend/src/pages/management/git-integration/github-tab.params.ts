import type {
  GitInsightsPeriod, GitInsightsRange, GitPullRequestState, GitSyncHistoryStatus, GitSyncHistoryType, GitTaskLinkFilter,
} from "@/types/features/git-integration";

/**
 * WS-GH-01: the workspace GitHub tab keeps its whole state in the URL
 * (`?tab=github&view=pulls&state=OPEN&pr=12`), so reloads, the back button and
 * shared links land on the same screen even though the layout remounts.
 */
export type GitHubView = "insights" | "commits" | "pulls" | "reviews" | "members" | "unmapped" | "rules" | "compliance" | "reports" | "history";
/**
 * WS-GH-03: views read from the development insights only (they work without a synchronized repository,
 * e.g. mock data). Members mixes both: its contribution table is always there, its GitHub accounts need a repository.
 */
export const INSIGHT_VIEWS: readonly GitHubView[] = ["reviews", "unmapped", "rules", "compliance", "reports"];
/** WS-GH-03: order of the commit list (newest first by default) or the PR list (recently updated first by default). */
export type GitHubSort = "newest" | "oldest";
/** WS-GH-03: how the commit activity chart is drawn. */
export type GitHubChartStyle = "bar" | "line";
/** WS-GH-03: merge commits in the commit list: hidden, or the only ones listed (all when absent). */
export type GitHubMergeFilter = "hide" | "only";
export type GitHubLinkFilter = Extract<GitTaskLinkFilter, "LINKED" | "NEEDS_ATTENTION">;

export interface GitHubTabState {
  view: GitHubView;
  /** WS-GH-02: period of the Insights activity; kept when switching views. */
  range: GitInsightsRange;
  /** WS-GH-02: first and last day (`YYYY-MM-DD`, both included) of a `custom` range; absent otherwise. */
  since?: string;
  until?: string;
  q: string;
  author?: string;
  branch?: string;
  link?: GitHubLinkFilter;
  /** WS-GH-02: commits of a day or week (`YYYY-MM-DD`, both included), set by clicking a chart column. */
  from?: string;
  to?: string;
  state?: GitPullRequestState;
  pr?: number;
  /** US-GI-06: a contributor highlighted in the Members view. */
  contributor?: number;
  /** US-GI-05: one repository of the project (`git_repositories.id`); all of them when absent. Kept across views. */
  repo?: number;
  /** WS-GH-03: chart style of the commit activity; absent = the remembered choice (else columns). Kept across views. */
  chart?: GitHubChartStyle;
  /** WS-GH-03: merge commits in the commit list. */
  merge?: GitHubMergeFilter;
  /** WS-GH-03: SHA of the commit opened in the detail sheet. */
  commit?: string;
  /** WS-GH-03: order of the commit or pull request list; absent = the list's default. */
  sort?: GitHubSort;
  /** WS-GH-03: reviewer of the Code review view: `u:<userId>` (member) or `c:<contributorId>` (unmapped account). */
  reviewer?: string;
  /** US-SY-06: Sync history filters, and the synchronization opened in the side panel (`job-12`, `webhook-80`). */
  type?: GitSyncHistoryType;
  status?: GitSyncHistoryStatus;
  entry?: string;
  page: number;
}

/** A place in the tab to open; omitted fields are cleared. */
export type GitHubTabTarget = Partial<Omit<GitHubTabState, "view">> & { view: GitHubView };
/** A change of the current state; `undefined` clears a field, and any change except `page`/`pr`/`entry` resets paging. */
export type GitHubTabPatch = Partial<Omit<GitHubTabState, "view">> & { view?: GitHubView };

export const GITHUB_TAB = "github";
export const GITHUB_TAB_PARAMS = ["view", "range", "since", "until", "q", "author", "branch", "link", "from", "to", "state", "pr", "contributor", "repo",
  "chart", "merge", "commit", "sort", "reviewer", "type", "status", "entry", "page"] as const;
export const DEFAULT_INSIGHTS_RANGE: GitInsightsRange = "30d";

const VIEWS: readonly GitHubView[] = ["insights", "commits", "pulls", "reviews", "members", "unmapped", "rules", "compliance", "reports", "history"];
/** WS-GH-03: earlier names of merged or renamed views. */
const VIEW_ALIASES: Record<string, GitHubView> = { contributors: "members", links: "unmapped" };
const SORTS: readonly GitHubSort[] = ["newest", "oldest"];
const REVIEWER = /^[uc]:\d{1,12}$/;
const CHART_STYLES: readonly GitHubChartStyle[] = ["bar", "line"];
const MERGE_FILTERS: readonly GitHubMergeFilter[] = ["hide", "only"];
const SHA = /^[0-9a-f]{7,40}$/i;
const SYNC_TYPES: readonly GitSyncHistoryType[] = ["INITIAL", "MANUAL", "RECONCILE", "WEBHOOK"];
const SYNC_STATUSES: readonly GitSyncHistoryStatus[] = ["PENDING", "PROCESSING", "SUCCESS", "PARTIAL_SUCCESS", "FAILED"];
const ENTRY = /^(job|webhook)-\d{1,12}$/;
const LINKS: readonly GitHubLinkFilter[] = ["LINKED", "NEEDS_ATTENTION"];
const STATES: readonly GitPullRequestState[] = ["OPEN", "MERGED", "CLOSED"];
const RANGES: readonly GitInsightsRange[] = ["7d", "30d", "90d", "6m", "1y", "all", "custom"];
const MAX_TEXT = 100;

function oneOf<T extends string>(values: readonly T[], raw: string | null): T | undefined {
  return values.find(value => value === raw);
}

function text(raw: string | null): string | undefined {
  const value = raw?.trim().slice(0, MAX_TEXT);
  return value || undefined;
}

/** A real calendar date `YYYY-MM-DD`, else undefined. */
function isoDate(raw: string | null): string | undefined {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? raw : undefined;
}

function positiveInt(raw: string | null): number | undefined {
  if (!raw || !/^\d{1,9}$/.test(raw)) return undefined;
  return Number(raw);
}

/** The Insights period of a tab state. */
export function periodOf(state: Pick<GitHubTabState, "range" | "since" | "until">): GitInsightsPeriod {
  return state.range === "custom" ? { range: "custom", since: state.since, until: state.until } : { range: state.range };
}

/** A `custom` range needs both days (swapped when reversed); otherwise the default range is used. */
function parsePeriod(params: URLSearchParams): GitInsightsPeriod {
  const range = oneOf(RANGES, params.get("range")) ?? DEFAULT_INSIGHTS_RANGE;
  if (range !== "custom") return { range };
  let since = isoDate(params.get("since"));
  let until = isoDate(params.get("until"));
  if (!since || !until) return { range: DEFAULT_INSIGHTS_RANGE };
  if (until < since) [since, until] = [until, since];
  return { range, since, until };
}

/** Reads the tab state; unknown or malformed values fall back to the defaults instead of failing. */
export function parseGitHubTabParams(params: URLSearchParams): GitHubTabState {
  let from = isoDate(params.get("from"));
  let to = isoDate(params.get("to"));
  if (from && !to) to = from;
  if (to && !from) from = to;
  if (from && to && to < from) [from, to] = [to, from];
  return {
    view: oneOf(VIEWS, params.get("view")) ?? VIEW_ALIASES[params.get("view") ?? ""] ?? "insights",
    ...parsePeriod(params),
    q: text(params.get("q")) ?? "",
    author: text(params.get("author")),
    branch: text(params.get("branch")),
    link: oneOf(LINKS, params.get("link")),
    from,
    to,
    state: oneOf(STATES, params.get("state")),
    pr: positiveInt(params.get("pr")),
    contributor: positiveInt(params.get("contributor")),
    repo: positiveInt(params.get("repo")),
    chart: oneOf(CHART_STYLES, params.get("chart")),
    merge: oneOf(MERGE_FILTERS, params.get("merge")),
    commit: SHA.test(params.get("commit") ?? "") ? params.get("commit")!.toLowerCase() : undefined,
    sort: oneOf(SORTS, params.get("sort")),
    reviewer: REVIEWER.test(params.get("reviewer") ?? "") ? params.get("reviewer")! : undefined,
    type: oneOf(SYNC_TYPES, params.get("type")),
    status: oneOf(SYNC_STATUSES, params.get("status")),
    entry: ENTRY.test(params.get("entry") ?? "") ? params.get("entry")! : undefined,
    page: positiveInt(params.get("page")) ?? 0,
  };
}

/**
 * WS-GH-03: parameters of the development-insight views (Unmapped, Rules, Compliance, Reports) all start
 * with `git` followed by a capital (`gitSection`, `gitReportSprintId`, …).
 */
function clearInsightParams(next: URLSearchParams) {
  for (const key of [...next.keys()]) if (/^git[A-Z]/.test(key)) next.delete(key);
}

/** Removes every GitHub tab parameter (used when leaving the tab), the development-insight views' included. */
export function clearGitHubTabParams(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  for (const key of GITHUB_TAB_PARAMS) next.delete(key);
  clearInsightParams(next);
  return next;
}

function write(next: URLSearchParams, state: GitHubTabState) {
  for (const key of GITHUB_TAB_PARAMS) next.delete(key);
  if (state.view !== "insights") next.set("view", state.view);
  if (state.range !== DEFAULT_INSIGHTS_RANGE) next.set("range", state.range);
  if (state.range === "custom" && state.since && state.until) {
    next.set("since", state.since);
    next.set("until", state.until);
  }
  if (state.q) next.set("q", state.q);
  if (state.author) next.set("author", state.author);
  if (state.branch) next.set("branch", state.branch);
  if (state.link) next.set("link", state.link);
  if (state.from) next.set("from", state.from);
  if (state.to) next.set("to", state.to);
  if (state.state) next.set("state", state.state);
  if (state.pr !== undefined) next.set("pr", String(state.pr));
  if (state.contributor !== undefined) next.set("contributor", String(state.contributor));
  if (state.repo !== undefined) next.set("repo", String(state.repo));
  if (state.chart) next.set("chart", state.chart);
  if (state.merge) next.set("merge", state.merge);
  if (state.commit) next.set("commit", state.commit);
  if (state.sort) next.set("sort", state.sort);
  if (state.reviewer) next.set("reviewer", state.reviewer);
  if (state.type) next.set("type", state.type);
  if (state.status) next.set("status", state.status);
  if (state.entry) next.set("entry", state.entry);
  if (state.page > 0) next.set("page", String(state.page));
  return next;
}

/**
 * Opens the GitHub tab at `target` (other GitHub parameters are cleared, `project` is kept).
 * WS-GH-03: the chart style is kept unless `target` sets it; the previous view's insight parameters are dropped.
 */
export function openGitHubTabParams(params: URLSearchParams, target: GitHubTabTarget): URLSearchParams {
  const next = new URLSearchParams(params);
  const chart = oneOf(CHART_STYLES, params.get("chart"));
  next.set("tab", GITHUB_TAB);
  clearInsightParams(next);
  return write(next, { q: "", page: 0, chart, ...target, range: target.range ?? DEFAULT_INSIGHTS_RANGE });
}

/** Applies a change to the current tab state. */
export function patchGitHubTabParams(params: URLSearchParams, patch: GitHubTabPatch): URLSearchParams {
  const current = parseGitHubTabParams(params);
  const keepsPaging = Object.keys(patch).every(key => ["page", "pr", "range", "since", "until", "entry", "chart", "commit"].includes(key));
  const merged: GitHubTabState = { ...current, ...patch, q: patch.q ?? ("q" in patch ? "" : current.q),
    range: patch.range ?? current.range, view: patch.view ?? current.view };
  if (merged.range !== "custom") {
    merged.since = undefined;
    merged.until = undefined;
  }
  if (!keepsPaging && !("page" in patch)) merged.page = 0;
  return write(new URLSearchParams(params), merged);
}

const LEGACY_SECTIONS: Record<string, GitHubView> = {
  commits: "commits", "commit-analytics": "commits",
  "pull-requests": "pulls", "pr-analytics": "pulls", reviews: "reviews",
  contributors: "members", unmapped: "unmapped",
  rules: "rules", compliance: "compliance", reports: "reports",
};

/**
 * WS-GH-03: where an old Git Activity link (`?tab=git-activity&gitSection=…`) now lands: the matching
 * view of the GitHub tab, its filters carried over; a task-scoped link (`taskId`) opens the task's Git
 * activity page. Other parameters (`project`, …) are kept.
 */
export function legacyGitActivityUrl(params: URLSearchParams, workspaceId: number): string {
  const taskId = params.get("taskId");
  if (taskId && /^\d+$/.test(taskId)) {
    const keep = new URLSearchParams();
    for (const key of ["gitReturnTab", "gitReturnProject", "taskCode"]) {
      const value = params.get(key);
      if (value) keep.set(key, value);
    }
    const search = keep.toString();
    return `/management/workspaces/${workspaceId}/tasks/${taskId}/git-activities${search ? `?${search}` : ""}`;
  }
  const view = LEGACY_SECTIONS[params.get("gitSection") ?? ""] ?? "insights";
  const next = new URLSearchParams(params);
  next.set("tab", GITHUB_TAB);
  const from = isoDate(params.get("gitCommitFrom"));
  const to = isoDate(params.get("gitCommitTo"));
  if (view === "commits") {
    const q = text(params.get("gitCommitSearch"));
    const branch = text(params.get("gitCommitBranch"));
    if (q) next.set("q", q);
    if (branch) next.set("branch", branch);
    if (from) next.set("from", from);
    if (to) next.set("to", to);
    // Git Activity hid merge commits unless asked to include them.
    if (params.get("gitCommitIncludeMergeCommits") !== "true") next.set("merge", "hide");
  }
  if (view === "pulls" || view === "reviews") {
    const prFrom = isoDate(params.get("gitPrFrom"));
    const prTo = isoDate(params.get("gitPrTo"));
    if (prFrom) next.set("from", prFrom);
    if (prTo) next.set("to", prTo);
  }
  if (view === "pulls") {
    const q = text(params.get("gitPrSearch"));
    if (q) next.set("q", q);
    if (params.get("gitPrSort") === "oldest") next.set("sort", "oldest");
  }
  if (view === "members" && from && to) {
    next.set("range", "custom");
    next.set("since", from);
    next.set("until", to);
  }
  // The old report type parameter had no `git` prefix.
  if (view === "reports" && params.get("report") === "sprint") next.set("gitReportType", "sprint");
  next.delete("report");
  // Reports keep their own filters; every other old parameter is dropped.
  for (const key of [...next.keys()]) {
    if (/^git[A-Z]/.test(key) && !(view === "reports" && key.startsWith("gitReport"))) next.delete(key);
  }
  if (view !== "insights") next.set("view", view);
  return `/management/workspaces/${workspaceId}?${next}`;
}
