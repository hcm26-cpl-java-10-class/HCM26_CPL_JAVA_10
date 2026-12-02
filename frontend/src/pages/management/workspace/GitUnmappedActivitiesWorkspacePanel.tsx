import { useGitActivityParam } from "./git-activity-url-context";
import { useDeferredValue, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, CalendarRange, GitCommitHorizontal, GitPullRequest, Link2, PanelRightOpen } from "lucide-react";
import { workspaceGitApi, type GitUnmappedActivity, type GitUnmappedActivityType } from "@/api/features/workspace-git.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/usePermissions";
import type { GitInsightsPeriod } from "@/types/features/git-integration";
import { Segmented } from "@/pages/management/git-integration/components/activity/ActivityControls";
import { InsightsPeriodPicker } from "@/pages/management/git-integration/components/activity/InsightsPeriodPicker";
import { periodBounds, periodLabel } from "@/pages/management/git-integration/insights.utils";
import { cn } from "@/lib/utils";
import { ContributorAvatar } from "@/pages/management/git-integration/components/activity/ContributorAvatar";
import { InsightError, InsightPager, InsightPanel, KpiStrip, SummaryChip, ToneIcon, ToolbarSearch } from "./InsightPanel";
import { LinkTaskDialog, type LinkableActivity } from "./LinkTaskDialog";
import { errorMessage, REASON_CLASS } from "./validation-status";
import { WorkspaceEmptyState } from "./workspace.shared";

const ALL = "ALL";
const TYPES: Array<{ id: GitUnmappedActivityType; label: ReactNode }> = [
  { id: "ALL", label: "All" },
  { id: "COMMIT", label: <><span className="size-1.5 rounded-full bg-sky-500" aria-hidden="true" />Commits</> },
  { id: "PULL_REQUEST", label: <><span className="size-1.5 rounded-full bg-violet-500" aria-hidden="true" />Pull requests</> },
];

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}

function linkable(item: GitUnmappedActivity): LinkableActivity {
  return { type: item.type, id: item.id, title: item.title, reason: item.reason,
    reference: item.type === "COMMIT" ? item.sha?.slice(0, 7) ?? String(item.id) : `#${item.number ?? item.id}` };
}

/**
 * WS-GH-03: Unmapped view of the GitHub tab — commits and pull requests without a task link, why they are
 * unmatched, and (for managers) a way to link them. The period is the tab's (same as Insights and Members).
 */
export function GitUnmappedActivitiesWorkspacePanel({ workspaceId, initialProjectId, period, onPeriod, onOpenCommit, onOpenPullRequest }: {
  workspaceId: number;
  initialProjectId?: number;
  period: GitInsightsPeriod;
  onPeriod: (period: GitInsightsPeriod) => void;
  /** Opens a commit (SHA) in the detail sheet. */
  onOpenCommit: (sha: string) => void;
  /** Opens a pull request (number) in the Pull requests view. */
  onOpenPullRequest: (number: number) => void;
}) {
  const { user, activeRole } = usePermissions();
  const [search, setSearch] = useGitActivityParam<string>("gitUnmappedSearch", "");
  const deferredSearch = useDeferredValue(search.trim());
  const [type, setType] = useGitActivityParam<GitUnmappedActivityType>("gitUnmappedType", ALL);
  const [page, setPage] = useGitActivityParam<number>("gitUnmappedPage", 0);
  const [linking, setLinking] = useState<LinkableActivity>();
  const { from, to } = periodBounds(period);
  const query = useQuery({
    queryKey: ["git-activity", "unmapped", workspaceId, user.email, activeRole, type, from, to, deferredSearch, page],
    queryFn: ({ signal }) => workspaceGitApi.unmappedActivities(workspaceId, {
      type, from, to, search: deferredSearch || undefined, page, size: 20,
    }, signal),
    retry: false,
  });
  // Totals per type for the headline numbers (one row each; the list itself follows the type filter).
  const totals = useQuery({
    queryKey: ["git-activity", "unmapped-totals", workspaceId, user.email, activeRole, from, to],
    queryFn: async ({ signal }) => {
      const [commits, pulls] = await Promise.all((["COMMIT", "PULL_REQUEST"] as const).map(kind =>
        workspaceGitApi.unmappedActivities(workspaceId, { type: kind, from, to, page: 0, size: 1 }, signal)));
      return { commits: commits.activities.totalElements, pulls: pulls.activities.totalElements };
    },
    retry: false,
  });
  const data = query.data?.activities;
  const activities = data?.content ?? [];
  const canManage = query.data?.canManage ?? false;
  const pickType = (value: GitUnmappedActivityType) => { setType(value); setPage(0); };

  return <InsightPanel icon={Link2} tone="amber" title="Unmapped" description="Commits and pull requests without a task link, and why they did not match."
    summary={data && <SummaryChip>{data.totalElements} {data.totalElements === 1 ? "activity" : "activities"}</SummaryChip>}
    toolbar={<>
      <ToolbarSearch value={search} onChange={value => { setSearch(value); setPage(0); }} placeholder="Search title, SHA or author" label="Search unmapped activities" />
      <Segmented label="Activity type" value={type} options={TYPES} onChange={pickType} />
      <InsightsPeriodPicker period={period} onChange={onPeriod} />
      <p className="w-full text-[11px] text-muted-foreground">Dates use Vietnam time: committed date for commits and creation date for pull requests. Both selected days are included.</p>
    </>}>
    <KpiStrip items={[
      { label: "Unmapped commits", value: totals.data?.commits ?? "—", icon: GitCommitHorizontal, tone: "sky", onClick: () => pickType("COMMIT") },
      { label: "Unmapped pull requests", value: totals.data?.pulls ?? "—", icon: GitPullRequest, tone: "violet", onClick: () => pickType("PULL_REQUEST") },
      { label: "Period", value: <span className="text-sm">{from && to ? periodLabel(from, to) : "All time"}</span>, icon: CalendarRange, tone: "teal" },
    ]} />
    {query.isPending ? <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-44 w-full" /></div>
      : query.isError ? <InsightError message={errorMessage(query.error, "Unmapped activities could not be loaded.")}
        busy={query.isFetching} onRetry={() => void query.refetch()} />
      : activities.length === 0 ? <WorkspaceEmptyState icon={Link2} title="Nothing unmapped"
        description="Every commit and pull request in this period is linked to a task, or none matches these filters." compact />
      : <div className="overflow-x-auto rounded-lg border"><Table className="min-w-[52rem]">
        <TableHeader><TableRow><TableHead>Activity</TableHead><TableHead>Author</TableHead>
          <TableHead>Why it is unmapped</TableHead><TableHead>Date</TableHead><TableHead className="text-right"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader>
        <TableBody>{activities.map(item => <TableRow key={item.type + "-" + item.id}>
          <TableCell className={cn("max-w-[24rem] border-l-2", item.type === "COMMIT" ? "border-l-sky-500 dark:border-l-sky-400" : "border-l-violet-500 dark:border-l-violet-400")}>
            <div className="flex items-start gap-2.5">
              <span className="sr-only">{item.type === "COMMIT" ? "Commit" : "Pull request"}</span>
              <ToneIcon icon={item.type === "COMMIT" ? GitCommitHorizontal : GitPullRequest} tone={item.type === "COMMIT" ? "sky" : "violet"} size="sm" />
              <div className="min-w-0"><p className="truncate font-medium" title={item.title}>{item.title}</p>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">{linkable(item).reference}{item.state && <span className="font-sans"> · {item.state}</span>}</p></div>
            </div>
          </TableCell>
          <TableCell><div className="flex items-center gap-2">
            <ContributorAvatar login={item.authorLogin ?? item.authorName} className="size-6" />
            <div className="min-w-0"><span>{item.authorName}</span>{item.authorLogin && <span className="block text-xs text-muted-foreground">@{item.authorLogin}</span>}</div>
          </div></TableCell>
          <TableCell><Badge variant="outline" className={cn("gap-1.5 whitespace-normal", REASON_CLASS)}><span className="size-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />{item.reason}</Badge></TableCell>
          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{formatDate(item.occurredAt)}</TableCell>
          <TableCell className="text-right"><div className="flex justify-end gap-1">
            {(item.type === "COMMIT" ? item.sha : item.number) != null && <Button size="sm" variant="ghost"
              onClick={() => item.type === "COMMIT" ? onOpenCommit(item.sha!) : onOpenPullRequest(item.number!)}>
              <PanelRightOpen />Details
            </Button>}
            {item.htmlUrl && <Button size="icon" variant="ghost" className="size-8" asChild>
              <a href={item.htmlUrl} target="_blank" rel="noreferrer" aria-label={`Open ${linkable(item).reference} on GitHub`}><ArrowUpRight className="size-3.5" /></a>
            </Button>}
            {canManage && <Button size="sm" variant="outline" onClick={() => setLinking(linkable(item))}><Link2 />Link task</Button>}
          </div></TableCell>
        </TableRow>)}</TableBody>
      </Table></div>}
    {data && <InsightPager page={page} totalPages={data.totalPages} totalElements={data.totalElements} busy={query.isFetching}
      onPage={setPage} label="Unmapped activities" />}
    <LinkTaskDialog workspaceId={workspaceId} activity={linking} initialProjectId={initialProjectId} onClose={() => setLinking(undefined)} />
  </InsightPanel>;
}
