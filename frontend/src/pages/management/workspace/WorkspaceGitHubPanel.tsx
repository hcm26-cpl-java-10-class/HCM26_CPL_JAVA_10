import { ClipboardCheck, FileBarChart2, GitCommitHorizontal, GitPullRequest, History, LayoutDashboard, Link2, Loader2, RefreshCw,
  Settings2, ShieldCheck, TriangleAlert, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { usePermissions } from "@/hooks/usePermissions";
import type { GitInsightsPeriod, GitRepositoryActivity, GitTaskRef } from "@/types/features/git-integration";
import type { WorkspaceAssignmentContext } from "@/types/features/project-assignment";
import { workspaceGitApi } from "@/api/features/workspace-git.api";
import {
  clearGitHubTabParams, INSIGHT_VIEWS, openGitHubTabParams, parseGitHubTabParams, patchGitHubTabParams, periodOf,
  type GitHubChartStyle, type GitHubTabPatch, type GitHubTabTarget, type GitHubView,
} from "@/pages/management/git-integration/github-tab.params";
import { syncInProgress, useGitHubAccounts, useProjectRepository, useRepositoryActivity } from "@/pages/management/git-integration/useGitIntegration";
import { ConnectAccountBanner, ConnectAccountButton } from "@/pages/management/git-integration/components/members/ConnectAccountBanner";
import { GitHubAccountChip } from "@/pages/management/git-integration/components/members/GitHubAccountChip";
import { MembersView } from "@/pages/management/git-integration/components/members/MembersView";
import { ProjectRepositoryCard } from "@/pages/management/git-integration/components/ProjectRepositoryCard";
import { Segmented } from "@/pages/management/git-integration/components/activity/ActivityControls";
import { CommitList } from "@/pages/management/git-integration/components/activity/CommitList";
import { PullRequestsView } from "@/pages/management/git-integration/components/activity/PullRequestList";
import { RepositoryInsights } from "@/pages/management/git-integration/components/activity/RepositoryInsights";
import { SyncHistoryView } from "@/pages/management/git-integration/components/sync-history/SyncHistoryView";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isConnectBannerSnoozed, readChartStyle, snoozeConnectBanner, writeChartStyle } from "@/pages/management/git-integration/git-integration.storage";
import { GitActivityUrlState } from "./git-activity-url-state";
import { GitProjectScopeContext, gitProjectScope } from "./git-project-scope";
import { GitCommitDetailSheet } from "./GitCommitDetailSheet";
import { GitContributorsView } from "./GitContributorsView";
import { GitDevelopmentReportWorkspacePanel } from "./GitDevelopmentReportWorkspacePanel";
import { CodeReviewView, PullRequestSummaryStrip } from "./GitPullRequestInsights";
import { GitDevelopmentComplianceWorkspacePanel } from "./GitDevelopmentComplianceWorkspacePanel";
import { GitDevelopmentRulesWorkspacePanel } from "./GitDevelopmentRulesWorkspacePanel";
import { GitUnmappedActivitiesWorkspacePanel } from "./GitUnmappedActivitiesWorkspacePanel";

const CARD = "min-w-0 gap-0 overflow-hidden border-slate-200/80 py-0 shadow-none dark:border-border";
// `overflow-clip` keeps the rounded corners without becoming a scroll container, so sticky day headers still stick.
const LIST_CARD = "min-w-0 overflow-clip rounded-xl border border-slate-200/80 bg-card dark:border-border";

function Count({ value }: { value?: number }) {
  if (value === undefined) return null;
  return <span className="rounded-full bg-current/15 px-1.5 text-[10px] font-semibold tabular-nums leading-4">{value}</span>;
}

function SyncHealth({ activity, onReview }: { activity: GitRepositoryActivity; onReview?: () => void }) {
  const { hasPermission } = usePermissions();
  if (activity.pendingEvents === 0 && activity.failedEvents === 0) return null;
  return <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
    {activity.pendingEvents > 0 && <span className="inline-flex items-center gap-1">
      <RefreshCw className="size-3" aria-hidden="true" />{activity.pendingEvents} GitHub {activity.pendingEvents === 1 ? "event" : "events"} being processed
    </span>}
    {activity.failedEvents > 0 && <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
      <TriangleAlert className="size-3" aria-hidden="true" />{activity.failedEvents} {activity.failedEvents === 1 ? "event" : "events"} could not be synchronized
      {onReview
        // US-SY-06: the PM reviews (and retries) them in the project's Sync history.
        ? <button type="button" onClick={onReview} className="font-medium underline underline-offset-2">Review</button>
        : hasPermission("GIT_INTEGRATION_MANAGE") && <Link to="/git-integration#webhook-deliveries" className="font-medium underline underline-offset-2">Review</Link>}
    </span>}
  </p>;
}

/** US-SY-01 AC03: no commit yet, either because the history is still being imported or the repository is empty. */
function EmptyHistory({ importing, branch }: { importing: boolean; branch?: string | null }) {
  return <div role="status" className="flex items-start gap-3 rounded-xl border border-dashed border-slate-300 bg-card px-4 py-5 dark:border-border">
    <span aria-hidden="true" className={importing
      ? "flex size-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-950 dark:text-sky-300"
      : "flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300"}>
      {importing ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> : <GitCommitHorizontal className="size-4" />}
    </span>
    <div className="min-w-0 space-y-0.5">
      <p className="text-sm font-medium">{importing ? "Importing the commit history…" : "This repository has no commits yet"}</p>
      <p className="text-xs text-muted-foreground">
        {importing ? "Commits appear here as soon as they are imported. You can keep working meanwhile."
          : <>Commits pushed to <span className="font-mono text-foreground">{branch ?? "the default branch"}</span> will appear here automatically.</>}
      </p>
    </div>
  </div>;
}

/** US-GI-05: narrows Insights, Commits and Pull requests to one repository when the project linked several. */
function RepositoryFilter({ activity, value, onChange }: {
  activity: GitRepositoryActivity;
  value?: number;
  onChange: (repo: number | undefined) => void;
}) {
  const repositories = activity.repositories ?? [];
  if (repositories.length < 2) return null;
  return <Select value={value === undefined ? "all" : String(value)} onValueChange={next => onChange(next === "all" ? undefined : Number(next))}>
    <SelectTrigger size="sm" aria-label="Repository" className="h-8 max-w-64 text-xs">
      <SelectValue />
    </SelectTrigger>
    <SelectContent align="end">
      <SelectItem value="all">All repositories</SelectItem>
      {repositories.map(repository => <SelectItem key={repository.id} value={String(repository.id)}>
        {repository.fullName}{repository.status === "INACTIVE" ? " (unlinked)" : repository.status === "DISCONNECTED" ? " (disconnected)" : ""}
      </SelectItem>)}
    </SelectContent>
  </Select>;
}

/**
 * WS-GH-01: GitHub tab of a workspace (`?tab=github`). The repository card on top
 * (link, sync state, alerts) followed by Insights, Commits and Pull requests of the
 * project's repository — a module reads its master's. All state lives in the URL.
 * US-GI-05: the views cover every repository the project linked (unlinked ones included, labelled),
 * so they stay available after an unlink; `repo` narrows them to one.
 * WS-GH-03: the former Git Activity tab lives here too — Code review, Unmapped, Rules, Compliance and Reports
 * read the development insights, so they also work without a synchronized repository (mock data); Members
 * shows each person's contributions above the GitHub account mapping.
 */
export function WorkspaceGitHubPanel({ workspaceId, projectId, assignedProjectIds, projectScope }: {
  workspaceId: number;
  projectId: number;
  /** Projects of this workspace the viewer may open; a task of another project is not navigated to. */
  assignedProjectIds: number[];
  /** WS-GH-03: project hierarchy of the workspace, for the project filters of the development insights. */
  projectScope?: WorkspaceAssignmentContext;
}) {
  const [params, setParams] = useSearchParams();
  const state = parseGitHubTabParams(params);
  const { hasPermission, user, activeRole } = usePermissions();
  // WS-GH-03: same rule as the former Git Activity tab.
  const canViewInsights = hasPermission("WORKSPACE_READ") || hasPermission("VIEW_PROJECT_WORKSPACE");
  const scope = gitProjectScope(projectScope, projectId);
  // An unassigned master has no query project: the development insights then read the union of its allowed modules.
  const scopeOption = scope.projects.find(item => item.id === projectId);
  const insightProjectId = scopeOption ? scopeOption.queryProjectId : projectId;
  const chart: GitHubChartStyle = state.chart ?? readChartStyle();
  const unmapped = useQuery({
    queryKey: ["git-activity", "unmapped-count", workspaceId, user.email, activeRole],
    queryFn: ({ signal }) => workspaceGitApi.unmappedActivities(workspaceId, { page: 0, size: 1 }, signal),
    enabled: canViewInsights,
    retry: false,
  });
  const repository = useProjectRepository(projectId);
  const linked = !!repository.data?.repository;
  // US-GI-05: the data of unlinked repositories stays visible.
  const hasData = linked || (repository.data?.previousRepositories?.length ?? 0) > 0;
  const activity = useRepositoryActivity(projectId, hasData);
  // Without repository data, a view of the synchronized repository falls back to Members (its contributions part).
  const view: GitHubView = !hasData && !repository.isPending && canViewInsights && !INSIGHT_VIEWS.includes(state.view)
    && state.view !== "members" ? "members" : state.view;
  // US-GI-06: one request feeds the Connect banner, the Members view and its count.
  const accounts = useGitHubAccounts(projectId, linked);
  const overview = accounts.data;
  // "Not now" hides the banner for a week (per master); the strip then offers a compact button.
  const [snoozedNow, setSnoozedNow] = useState(false);
  const canConnect = !!overview && overview.viewer.canConnect && !overview.viewer.mapped;
  // Members offers Connect on the viewer's own row, so neither the banner nor the strip button shows there.
  const inMembers = view === "members";
  // US-SY-06: Sync history, for whoever manages the project (it picks one repository itself).
  const canViewHistory = !!repository.data?.canViewSyncHistory;
  const inHistory = view === "history";
  const showBanner = linked && canConnect && !inMembers && !snoozedNow && !isConnectBannerSnoozed(overview!.master.id);

  // Filters replace the history entry; opening a task pushes one so Back returns here.
  const update = (patch: GitHubTabPatch) => setParams(previous => patchGitHubTabParams(previous, patch), { replace: true });
  const navigate = (target: GitHubTabTarget) => setParams(previous => openGitHubTabParams(previous, target), { replace: true });
  // WS-GH-02: a module's task opens in that module's Backlog (when the viewer is assigned to it).
  const openTask = (ref: GitTaskRef) => {
    if (ref.itemId == null) return;
    const target = ref.itemProjectId ?? projectId;
    if (target !== projectId && !assignedProjectIds.includes(target)) {
      toast.info("This task belongs to a project you are not assigned to.");
      return;
    }
    setParams(previous => {
      const next = clearGitHubTabParams(previous);
      next.set("tab", "backlog");
      next.set("itemId", String(ref.itemId));
      if (target !== projectId) next.set("project", String(target));
      return next;
    });
  };

  const data = activity.data;
  const repositoryViews: Array<{ id: GitHubView; label: ReactNode }> = hasData ? [
    { id: "insights", label: <><LayoutDashboard className="size-3.5" aria-hidden="true" />Insights</> },
    { id: "commits", label: <><GitCommitHorizontal className="size-3.5" aria-hidden="true" />Commits<Count value={data?.commitCount} /></> },
    { id: "pulls", label: <><GitPullRequest className="size-3.5" aria-hidden="true" />Pull requests<Count value={data?.pullRequests.open} /></> },
  ] : [];
  const insightViews: Array<{ id: GitHubView; label: ReactNode }> = canViewInsights ? [
    { id: "unmapped", label: <><Link2 className="size-3.5" aria-hidden="true" />Unmapped<Count value={unmapped.data?.activities.totalElements} /></> },
    { id: "rules", label: <><Settings2 className="size-3.5" aria-hidden="true" />Rules</> },
    { id: "compliance", label: <><ShieldCheck className="size-3.5" aria-hidden="true" />Compliance</> },
    { id: "reports", label: <><FileBarChart2 className="size-3.5" aria-hidden="true" />Reports</> },
  ] : [];
  const views: Array<{ id: GitHubView; label: ReactNode }> = [
    ...repositoryViews,
    ...(canViewInsights ? [{ id: "reviews" as const, label: <><ClipboardCheck className="size-3.5" aria-hidden="true" />Code review</> }] : []),
    ...(hasData || canViewInsights ? [{ id: "members" as const, label: <><Users className="size-3.5" aria-hidden="true" />Members
      {overview && overview.summary.unmappedContributors > 0 && <span title={`${overview.summary.unmappedContributors} unmapped contributors`}
        className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold tabular-nums leading-4 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
        <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />{overview.summary.unmappedContributors}
      </span>}</> }] : []),
  ];
  const systemViews: Array<{ id: GitHubView; label: ReactNode }> =
    hasData && canViewHistory ? [{ id: "history", label: <><History className="size-3.5" aria-hidden="true" />Sync history</> }] : [];
  const changeView = (next: GitHubView) =>
    navigate({ view: next, ...periodOf(state), repo: next === "history" || inHistory ? undefined : repo });
  const changeChart = (next: GitHubChartStyle) => {
    writeChartStyle(next);
    update({ chart: next });
  };
  /** Opens a development-insight view with some of its own `git*` filters set (e.g. a rule or an activity type). */
  const openInsight = (next: GitHubView, filters: Record<string, string>) => setParams(previous => {
    const params = openGitHubTabParams(previous, { view: next, ...periodOf(state) });
    for (const [key, value] of Object.entries(filters)) params.set(key, value);
    return params;
  }, { replace: true });
  const setPeriod = (period: GitInsightsPeriod) => update({ range: period.range, since: period.since, until: period.until });
  /** Development-insight panels read their own `git*` URL parameters and project filter. */
  const insightPanel = (panel: ReactNode) => <GitProjectScopeContext.Provider value={scope}>
    <GitActivityUrlState>{panel}</GitActivityUrlState>
  </GitProjectScopeContext.Provider>;

  // Shown on Insights when nothing is linked now (only unlinked repositories).
  const repositoryName = repository.data?.repository?.fullName ?? repository.data?.previousRepositories?.[0]?.fullName ?? "the repository";
  // Sync history reads one repository: the one in the URL is checked by the server (404 when not the project's).
  const repo = inHistory ? state.repo : data?.repositories?.some(item => item.id === state.repo) ? state.repo : undefined;
  const filters = { ...state, repo };

  // WS-GH-03: "Assign to member" in the contributions table highlights the account in the section below.
  const assignContributor = (contributor: number) => {
    update({ contributor });
    window.requestAnimationFrame(() => document.getElementById("github-accounts")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  let content: ReactNode = null;
  if (view === "members" && (canViewInsights || hasData)) {
    // WS-GH-03: one Members view — contributions (former Contributors) above the GitHub account mapping.
    content = <div className="min-w-0 space-y-6">
      {canViewInsights && <GitContributorsView workspaceId={workspaceId} projectId={insightProjectId} period={periodOf(state)} repositoryId={repo}
        onPeriod={period => update({ range: period.range, since: period.since, until: period.until })}
        onOpenCommits={author => navigate({ view: "commits", author, ...periodOf(state), repo })}
        onAssign={hasData && overview?.viewer.canManage ? assignContributor : undefined} />}
      {hasData && <section id="github-accounts" aria-label="GitHub accounts" className="scroll-mt-24 space-y-2">
        {canViewInsights && <h3 className="border-b pb-2 text-sm font-semibold">GitHub accounts</h3>}
        <MembersView projectId={projectId} overview={overview} loading={accounts.isPending} error={accounts.isError}
          onRetry={() => void accounts.refetch()} highlight={state.contributor} />
      </section>}
    </div>;
  } else if (view === "reviews" && canViewInsights) {
    content = <CodeReviewView workspaceId={workspaceId} projectId={insightProjectId} repositoryId={repo}
      reviewer={state.reviewer} from={state.from} to={state.to} onChange={update}
      onOpenPullRequest={pr => navigate({ view: "pulls", pr, ...periodOf(state), repo })} />;
  } else if (view === "unmapped" && canViewInsights) {
    content = insightPanel(<GitUnmappedActivitiesWorkspacePanel workspaceId={workspaceId} initialProjectId={projectId}
      period={periodOf(state)} onPeriod={setPeriod} onOpenCommit={commit => update({ commit })}
      onOpenPullRequest={pr => navigate({ view: "pulls", pr, ...periodOf(state) })} />);
  } else if (view === "rules" && canViewInsights) {
    content = insightPanel(<GitDevelopmentRulesWorkspacePanel workspaceId={workspaceId}
      onOpenCompliance={rule => openInsight("compliance", rule ? { gitComplianceRuleType: rule } : {})} />);
  } else if (view === "compliance" && canViewInsights) {
    content = insightPanel(<GitDevelopmentComplianceWorkspacePanel workspaceId={workspaceId} initialProjectId={projectId}
      period={periodOf(state)} onPeriod={setPeriod} canLink={unmapped.data?.canManage ?? false}
      onOpenCommit={commit => update({ commit })} onConfigureRules={() => changeView("rules")} />);
  } else if (view === "reports" && canViewInsights) {
    content = insightPanel(<GitDevelopmentReportWorkspacePanel workspaceId={workspaceId} initialProjectId={projectId} chart={chart}
      onOpenUnmapped={type => openInsight("unmapped", { gitUnmappedType: type })} />);
  } else if (INSIGHT_VIEWS.includes(view)) {
    content = <div role="status" className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
      Workspace access is required to view development insights.
    </div>;
  } else if (hasData) {
    if (inHistory) {
      content = canViewHistory
        ? <div className={LIST_CARD}><SyncHistoryView projectId={projectId} state={filters} onChange={update} canLink={!!repository.data?.canLink} /></div>
        : <div role="status" className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          Only the project manager can view the synchronization history.
        </div>;
    } else if (view === "commits") {
      content = <div className={LIST_CARD}><CommitList projectId={projectId} filters={filters} onChange={update} onOpenTask={openTask}
        onDetails={canViewInsights ? commit => update({ commit: commit.sha }) : undefined}
        onOpenTaskLinks={canViewInsights ? () => changeView("unmapped") : undefined} /></div>;
    } else if (view === "pulls") {
      content = <div className={LIST_CARD}>
        {canViewInsights && <PullRequestSummaryStrip workspaceId={workspaceId} projectId={insightProjectId} repositoryId={repo}
          from={state.from} to={state.to} />}
        <PullRequestsView projectId={projectId} filters={filters} onChange={update} onOpenTask={openTask} />
      </div>;
    } else if (activity.isPending) {
      content = <div role="status" aria-label="Loading insights" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map(index => <Skeleton key={index} className="h-[78px] rounded-xl" />)}
      </div>;
    } else if (activity.isError || !data) {
      content = <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
        Repository activity could not be loaded.
        <button type="button" className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => void activity.refetch()}>Try again</button>
      </div>;
    } else if (data.commitCount === 0 && (syncInProgress(repository.data)
      || (repository.data?.latestSync?.status === "SUCCEEDED" && repository.data.latestSync.stats.emptyRepository === true))) {
      content = <EmptyHistory importing={syncInProgress(repository.data)} branch={repository.data?.repository?.defaultBranch} />;
    } else {
      content = <RepositoryInsights projectId={projectId} activity={data} repositoryName={repositoryName} repositoryId={repo}
        defaultBranch={repository.data?.repository?.defaultBranch} period={periodOf(state)}
        onPeriod={period => update({ range: period.range, since: period.since, until: period.until })} onNavigate={navigate} onOpenTask={openTask}
        chart={chart} onChart={changeChart} onOpenContributors={canViewInsights ? () => changeView("members") : undefined} />;
    }
  }

  return <div className="min-w-0 space-y-4">
    <Card className={CARD}>
      <ProjectRepositoryCard projectId={projectId} showActivity={false} variant="strip"
        extra={overview && (overview.viewer.mapped
          ? <GitHubAccountChip login={overview.members.find(m => m.userId === overview.viewer.userId)?.github?.login ?? overview.viewer.identity?.login ?? null}
            title={`You are connected · applies to ${overview.master.name ?? "the project"} and all its modules`} />
          // US-GI-06: still one click away after "Not now" hid the banner.
          : canConnect && !showBanner && !inMembers && <ConnectAccountButton projectId={projectId} login={overview.viewer.identity?.login} variant="outline" />)} />
    </Card>
    {showBanner && <ConnectAccountBanner projectId={projectId} overview={overview!}
      onSnooze={() => { snoozeConnectBanner(overview!.master.id); setSnoozedNow(true); }} />}
    {(hasData || canViewInsights) && <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* WS-GH-03: repository views │ development insights │ synchronization, as separate groups. */}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Segmented label="GitHub views" value={view} options={views} onChange={changeView} />
          {insightViews.length > 0 && <Segmented label="Development insights" value={view} options={insightViews} onChange={changeView} />}
          {systemViews.length > 0 && <Segmented label="Synchronization" value={view} options={systemViews} onChange={changeView} />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data && ["insights", "commits", "pulls", "reviews", "members"].includes(view) && <RepositoryFilter activity={data} value={repo}
            onChange={next => update({ repo: next, pr: undefined })} />}
          {data && linked && !inHistory && !INSIGHT_VIEWS.includes(view) && <SyncHealth activity={data}
            onReview={canViewHistory ? () => navigate({ view: "history", status: "FAILED" }) : undefined} />}
        </div>
      </div>
      {content}
    </>}
    {canViewInsights && <GitCommitDetailSheet workspaceId={workspaceId} sha={state.commit} repositoryId={repo}
      onClose={() => update({ commit: undefined })} />}
  </div>;
}
