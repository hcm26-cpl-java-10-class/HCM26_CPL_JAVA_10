import { useGitActivityParam } from "./git-activity-url-context";
import { useState } from "react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { Download, FileBarChart2, LoaderCircle } from "lucide-react";
import {
  workspaceGitApi, type GitActivitySummary, type GitActivityTrendPoint, type GitDeveloperActivityRow,
  type GitTaskTraceability, type GitUnmappedActivityType, type GitDeveloperOrder,
} from "@/api/features/workspace-git.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import { Segmented } from "@/pages/management/git-integration/components/activity/ActivityControls";
import { DateRangeFilter } from "@/pages/management/git-integration/components/activity/DateRangeFilter";
import { DeveloperActivityTable } from "./DeveloperActivityTable";
import { orderDevelopers, REPORT_COLORS } from "./developer-activity";
import { GitDeveloperSelect } from "./GitDeveloperSelect";
import { CommitTrendChart, DeveloperCommitsChart, DonutChart, TraceabilityChart } from "./GitReportCharts";
import { InsightError, InsightPanel, KpiStrip } from "./InsightPanel";
import { errorMessage } from "./validation-status";
import { WorkspaceEmptyState } from "./workspace.shared";

type ReportView = "project" | "sprint";
const ALL = "__all";

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(date);
}

/** What the screen shows of a project or a sprint report. */
interface ReportModel {
  title: string;
  subtitle?: string;
  mockData: boolean;
  repositoryConfigured: boolean;
  git: GitActivitySummary;
  trace: GitTaskTraceability;
  tasks: { total: number; todo: number; inProgress: number; review: number; done: number; unfinished?: number };
  developers: GitDeveloperActivityRow[];
  trend: GitActivityTrendPoint[];
}

/**
 * WS-GH-03: Reports view of the GitHub tab — a project or sprint development report on screen with the same
 * headline numbers, charts, developer table and order as its PDF/Excel export.
 */
export function GitDevelopmentReportWorkspacePanel({ workspaceId, initialProjectId, chart = "bar", onOpenUnmapped }: {
  workspaceId: number;
  initialProjectId?: number;
  /** Style of the commit trend chart (the tab's choice). */
  chart?: "bar" | "line";
  /** Opens the Unmapped view for a type of activity. */
  onOpenUnmapped: (type: Exclude<GitUnmappedActivityType, "ALL">) => void;
}) {
  const { user, activeRole, hasPermission } = usePermissions();
  const [view, setView] = useGitActivityParam<ReportView>("gitReportType", "project");
  const [projectId, setProjectId] = useGitActivityParam<number | undefined>("gitReportProjectId", initialProjectId, "number");
  const [sprintId, setSprintId] = useGitActivityParam<number | undefined>("gitReportSprintId", undefined, "number");
  const [sprintProjectId, setSprintProjectId] = useGitActivityParam<number | undefined>("gitReportSprintProjectId", undefined, "number");
  const [developerId, setDeveloperId] = useGitActivityParam<number | undefined>("gitReportDeveloperId", undefined, "number");
  const [contributorId, setContributorId] = useGitActivityParam<number | undefined>("gitReportContributorId", undefined, "number");
  const [from, setFrom] = useGitActivityParam<string>("gitReportFrom", "");
  const [to, setTo] = useGitActivityParam<string>("gitReportTo", "");
  const [selectedOrder, setOrder] = useGitActivityParam<GitDeveloperOrder>("gitReportDeveloperSort", "TOTAL_COMMITS");
  const order: GitDeveloperOrder = selectedOrder === "VIOLATING_COMMITS" ? selectedOrder : "TOTAL_COMMITS";
  const [exporting, setExporting] = useState<"PDF" | "EXCEL" | null>(null);
  const options = useQuery({
    queryKey: ["git-activity", "report-options", workspaceId, user.email, activeRole, projectId],
    queryFn: ({ signal }) => workspaceGitApi.reportOptions(workspaceId, projectId, signal),
    retry: false,
  });
  const sprintOptions = options.data?.sprints ?? [];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const defaultSprint = sprintOptions.find(sprint => sprint.name.startsWith("Git Activity Demo - Sprint Report"))
    ?? sprintOptions.find(sprint => sprint.startDate && sprint.endDate
      && sprint.startDate.slice(0, 10) <= today && sprint.endDate.slice(0, 10) >= today)
    ?? sprintOptions[0];
  const selectedSprintId = view === "sprint" ? sprintId ?? defaultSprint?.id : sprintId;
  const developerOptionsProjectId = sprintProjectId ?? projectId;
  const developerOptions = useQuery({
    queryKey: ["git-activity", "report-developer-options", workspaceId, user.email, activeRole, developerOptionsProjectId],
    queryFn: ({ signal }) => workspaceGitApi.reportOptions(workspaceId, developerOptionsProjectId, signal),
    retry: false,
  });
  const projectReport = useQuery({
    queryKey: ["git-activity", "project-report", workspaceId, user.email, activeRole, projectId, sprintId, developerId, contributorId, from, to],
    queryFn: ({ signal }) => workspaceGitApi.projectDevelopmentReport(workspaceId, {
      projectId, sprintId, developerId, contributorId, from: from || undefined, to: to || undefined,
    }, signal),
    enabled: view === "project",
    retry: false,
  });
  const sprintReport = useQuery({
    queryKey: ["git-activity", "sprint-report", workspaceId, user.email, activeRole, selectedSprintId],
    queryFn: ({ signal }) => workspaceGitApi.sprintDevelopmentReport(workspaceId, selectedSprintId!, signal),
    enabled: view === "sprint" && selectedSprintId != null,
    retry: false,
  });
  const selectedProjectName = options.data?.projects.find(project => project.id === projectId)?.name;
  const current = view === "sprint" ? sprintReport : projectReport;
  const model: ReportModel | undefined = view === "sprint"
    ? sprintReport.data && {
      title: sprintReport.data.sprintOverview.name,
      subtitle: `${formatDate(sprintReport.data.sprintOverview.startDate)} – ${formatDate(sprintReport.data.sprintOverview.endDate)}`,
      mockData: sprintReport.data.mockData, repositoryConfigured: sprintReport.data.repositoryConfigured,
      git: sprintReport.data.gitActivity, trace: sprintReport.data.taskTraceability,
      tasks: { total: sprintReport.data.sprintOverview.totalTasks, todo: sprintReport.data.sprintOverview.todoTasks,
        inProgress: sprintReport.data.sprintOverview.inProgressTasks, review: sprintReport.data.sprintOverview.reviewTasks,
        done: sprintReport.data.sprintOverview.doneTasks, unfinished: sprintReport.data.sprintOverview.unfinishedTasks },
      developers: sprintReport.data.developerActivity, trend: sprintReport.data.activityTrend ?? [],
    }
    : projectReport.data && {
      title: projectReport.data.projectName ?? selectedProjectName ?? "Project overview",
      subtitle: from || to ? `${from ? formatDate(from) : "Start"} – ${to ? formatDate(to) : "today"}` : "All time",
      mockData: projectReport.data.mockData, repositoryConfigured: projectReport.data.repositoryConfigured,
      git: projectReport.data.gitActivity, trace: projectReport.data.taskTraceability,
      tasks: { total: projectReport.data.totalTasks, todo: projectReport.data.todoTasks, inProgress: projectReport.data.inProgressTasks,
        review: projectReport.data.reviewTasks, done: projectReport.data.doneTasks },
      developers: projectReport.data.developerActivity, trend: projectReport.data.activityTrend ?? [],
    };
  const canExport = hasPermission("PROJECT_REPORT_EXPORT");
  const exportReport = async (format: "PDF" | "EXCEL") => {
    if (!model || exporting) return;
    setExporting(format);
    try {
      const response = view === "sprint"
        ? await workspaceGitApi.exportSprintDevelopmentReport(workspaceId, selectedSprintId!, format, order)
        : await workspaceGitApi.exportProjectDevelopmentReport(workspaceId, {
          projectId, sprintId, developerId, contributorId, from: from || undefined, to: to || undefined, format, developerSort: order,
        });
      const blobUrl = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = blobUrl;
      anchor.download = "development-report-" + (view === "sprint" ? "sprint-" + selectedSprintId : "project")
        + (format === "PDF" ? ".pdf" : ".xlsx");
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);
      toast.success((format === "PDF" ? "PDF" : "Excel") + " report downloaded.");
    } catch {
      toast.error("The report could not be exported. Check your workspace access and try again.");
    } finally {
      setExporting(null);
    }
  };
  const exportButton = (format: "PDF" | "EXCEL") => <Button type="button" size="sm" variant="outline"
    disabled={!model || exporting !== null || !canExport} title={canExport ? undefined : "Exporting needs the report export permission"}
    onClick={() => void exportReport(format)}>
    {exporting === format ? <LoaderCircle className="animate-spin" /> : <Download />}{format === "PDF" ? "Export PDF" : "Export Excel"}
  </Button>;

  return <InsightPanel icon={FileBarChart2} title="Reports"
    description="A project or sprint development report from the workspace's Git, task and member data — the same numbers as the PDF and Excel export."
    actions={<>{exportButton("PDF")}{exportButton("EXCEL")}</>}
    toolbar={<>
      <Segmented label="Report type" value={view} onChange={setView}
        options={[{ id: "project", label: "Project" }, { id: "sprint", label: "Sprint" }]} />
      <Select value={projectId?.toString() ?? ALL} onValueChange={value => {
        setProjectId(value === ALL ? undefined : Number(value)); setSprintId(undefined);
        setSprintProjectId(undefined); setDeveloperId(undefined); setContributorId(undefined);
      }}>
        <SelectTrigger size="sm" aria-label="Project" className="h-8 w-52 text-xs"><SelectValue placeholder="All projects" /></SelectTrigger>
        <SelectContent><SelectItem value={ALL}>All projects</SelectItem>
          {(options.data?.projects ?? []).map(project => <SelectItem key={project.id} value={String(project.id)}>{project.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={selectedSprintId?.toString() ?? ALL} onValueChange={value => {
        const selected = value === ALL ? undefined : sprintOptions.find(sprint => sprint.id === Number(value));
        setSprintId(selected?.id); setSprintProjectId(selected?.projectId);
        setDeveloperId(undefined); setContributorId(undefined);
      }}>
        <SelectTrigger size="sm" aria-label="Sprint" className="h-8 w-52 text-xs"><SelectValue placeholder="All sprints" /></SelectTrigger>
        <SelectContent>{view === "project" && <SelectItem value={ALL}>All sprints</SelectItem>}
          {sprintOptions.map(sprint => <SelectItem key={sprint.id} value={String(sprint.id)}>{sprint.name}</SelectItem>)}
        </SelectContent>
      </Select>
      {view === "project" && <>
        <GitDeveloperSelect developers={developerOptions.data?.developers ?? []}
          contributors={developerOptions.data?.contributors ?? []} disabled={developerOptions.isPending}
          value={{ developerId, contributorId }} label="Developer" className="h-8 w-52 text-xs"
          onChange={value => { setDeveloperId(value.developerId); setContributorId(value.contributorId); }} />
        <DateRangeFilter label="Activity" from={from || undefined} to={to || undefined}
          onChange={range => { setFrom(range.from ?? ""); setTo(range.to ?? ""); }} />
      </>}
    </>}>
    {view === "sprint" && selectedSprintId == null
      ? <WorkspaceEmptyState icon={FileBarChart2} title="Choose a sprint" description="Pick a sprint to see its development report." compact />
      : current.isPending ? <div className="space-y-3"><Skeleton className="h-6 w-56" />
        <div className="grid gap-2 sm:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>
        <Skeleton className="h-56" /></div>
      : current.isError ? <InsightError message={errorMessage(current.error, "The development report could not be loaded.")}
        busy={current.isFetching} onRetry={() => void current.refetch()} />
      : model && <ReportBody model={model} chart={chart} order={order} onOrderChange={setOrder} onOpenUnmapped={onOpenUnmapped} />}
  </InsightPanel>;
}

function ReportBody({ model, chart, order, onOrderChange, onOpenUnmapped }: {
  model: ReportModel;
  chart: "bar" | "line";
  order: GitDeveloperOrder;
  onOrderChange: (order: GitDeveloperOrder) => void;
  onOpenUnmapped: (type: Exclude<GitUnmappedActivityType, "ALL">) => void;
}) {
  const { git, trace, tasks } = model;
  const [page, setPage] = useGitActivityParam<number>("gitReportDeveloperPage", 0);
  const activeDevelopers = model.developers.filter(row => !row.noActivity).length;
  const traced = tasks.total > 0 ? Math.round((tasks.total - trace.tasksWithoutGitActivity) / tasks.total * 100) : null;
  const allCommits = git.totalCommits + git.mergeCommits;
  const noGit = allCommits + git.totalPullRequests + git.mergedPullRequests === 0;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h4 className="font-semibold">{model.title}</h4>{model.subtitle && <p className="text-xs text-muted-foreground">{model.subtitle}</p>}</div>
      {model.mockData && <Badge variant="secondary">Sample data</Badge>}
    </div>
    {!model.repositoryConfigured && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
      No GitHub repository is connected to this project yet. Task numbers are still available.
    </p>}
    <KpiStrip items={[
      { label: "Commits", value: git.totalCommits, hint: "Regular commits; merge commits are counted apart" },
      { label: "Merge commits", value: git.mergeCommits },
      { label: "PRs merged", value: git.mergedPullRequests },
      { label: "Active developers", value: activeDevelopers },
      { label: "Tasks with Git activity", value: traced == null ? "—" : `${traced}%`, hint: `${tasks.total - trace.tasksWithoutGitActivity} of ${tasks.total} tasks` },
    ]} />
    {noGit && model.repositoryConfigured && <p className="text-sm text-muted-foreground">No Git activity was synced for these filters.</p>}
    <div className="grid gap-3 lg:grid-cols-3">
      <CommitTrendChart trend={model.trend} variant={chart} className="lg:col-span-2" />
      <DonutChart title="Pull request outcome" unit="PRs" slices={[
        { label: "Merged", value: git.mergedPullRequests, color: REPORT_COLORS.violet },
        { label: "Still open", value: git.openPullRequests, color: REPORT_COLORS.aqua },
        { label: "Closed without merge", value: git.closedWithoutMergePullRequests, color: REPORT_COLORS.orange },
      ]} />
      <DeveloperCommitsChart developers={model.developers} />
      <DonutChart title="Task status" unit="tasks" slices={[
        { label: "To do", value: tasks.todo, color: REPORT_COLORS.yellow },
        { label: "In progress", value: tasks.inProgress, color: REPORT_COLORS.blue },
        { label: "In review", value: tasks.review, color: REPORT_COLORS.orange },
        { label: "Done", value: tasks.done, color: REPORT_COLORS.aqua },
      ]} />
      <TraceabilityChart rows={[
        { label: `Tasks (${tasks.total})`, linked: Math.max(0, tasks.total - trace.tasksWithoutGitActivity), unlinked: trace.tasksWithoutGitActivity },
        { label: `Commits (${allCommits})`, linked: Math.max(0, allCommits - trace.unmappedCommits), unlinked: Math.min(allCommits, trace.unmappedCommits) },
      ]} />
    </div>

    <section aria-label="Details" className="grid gap-3 lg:grid-cols-3">
      <MetricList title="Git activity" items={[
        ["Commits", git.totalCommits], ["Merge commits", git.mergeCommits], ["PRs opened", git.totalPullRequests],
        ["PRs merged", git.mergedPullRequests], ["PRs still open", git.openPullRequests], ["PRs closed without merge", git.closedWithoutMergePullRequests],
      ]} />
      <MetricList title="Tasks" items={[
        ["Total tasks", tasks.total], ["To do", tasks.todo], ["In progress", tasks.inProgress], ["In review", tasks.review], ["Done", tasks.done],
        ...(tasks.unfinished != null ? [["Unfinished", tasks.unfinished] as [string, number]] : []),
      ]} />
      <MetricList title="Task traceability" items={[
        ["Tasks with commits", trace.tasksWithCommits], ["Tasks with pull requests", trace.tasksWithPullRequests],
        ["Tasks without Git activity", trace.tasksWithoutGitActivity],
        ["Commits without task links", trace.unmappedCommits, trace.unmappedCommits > 0 ? () => onOpenUnmapped("COMMIT") : undefined],
        ["PRs without task links", trace.unmappedPullRequests, trace.unmappedPullRequests > 0 ? () => onOpenUnmapped("PULL_REQUEST") : undefined],
      ]} />
    </section>
    <p className="text-[11px] text-muted-foreground">Commits exclude merge commits, which are counted apart. PRs opened counts pull requests created in the period; PRs merged counts merges in the period, so a pull request opened earlier may count only as merged. A task without Git activity is not proof that it was not done.</p>

    <section aria-label="Developer activity" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">Developer activity</h4>
        <Select value={order} onValueChange={value => { onOrderChange(value as GitDeveloperOrder); setPage(0); }}>
          <SelectTrigger aria-label="Sort report developers" size="sm" className="h-8 w-52 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="TOTAL_COMMITS">Most total commits</SelectItem>
            <SelectItem value="VIOLATING_COMMITS">Most violating commits</SelectItem></SelectContent>
        </Select>
      </div>
      {model.developers.length === 0 ? <p className="text-sm text-muted-foreground">No member or contributor activity for these filters.</p>
        : <DeveloperActivityTable rows={orderDevelopers(model.developers, order)} page={page} onPageChange={setPage}
            order={order} showViolations label="report developers" />}
    </section>
  </div>;
}

/** A titled list of numbers; a row with an action opens the matching list. */
function MetricList({ title, items }: { title: string; items: Array<[string, number] | [string, number, (() => void) | undefined]> }) {
  return <section aria-label={title} className="rounded-xl border">
    <h5 className="border-b px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h5>
    <dl className="divide-y">{items.map(([label, value, open]) => <div key={label} className="flex items-center justify-between gap-2 px-4 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{open
        ? <button type="button" onClick={open} className="text-amber-700 underline-offset-2 hover:underline dark:text-amber-300"
          title={`Open ${label.toLowerCase()} in Unmapped`}>{value}</button>
        : value}</dd>
    </div>)}</dl>
  </section>;
}
