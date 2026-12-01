import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw, Search, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { workspaceGitApi, type GitDeveloperActivityRow } from "@/api/features/workspace-git.api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import type { GitInsightsPeriod } from "@/types/features/git-integration";
import { InsightsPeriodPicker } from "@/pages/management/git-integration/components/activity/InsightsPeriodPicker";
import { CHART_COLORS } from "@/pages/management/git-integration/components/git-integration.styles";
import { periodBounds, periodLabel } from "@/pages/management/git-integration/insights.utils";
import { DeveloperActivityTable } from "./DeveloperActivityTable";
import { totalCommits } from "./developer-activity";
import { WorkspaceEmptyState } from "./workspace.shared";

const TOP = 10;

function ChartTooltip({ active, payload }: { active?: boolean; payload?: ReadonlyArray<{ payload?: GitDeveloperActivityRow }> }) {
  const row = active ? payload?.[0]?.payload : undefined;
  if (!row) return null;
  return <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
    <p className="font-medium">{row.name}{row.login ? ` (@${row.login})` : ""}</p>
    <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
      <span className="size-2 rounded-[2px]" style={{ background: CHART_COLORS.bar }} aria-hidden="true" />{row.commits} commits
    </p>
    <p className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
      <span className="size-2 rounded-[2px]" style={{ background: CHART_COLORS.mergeCommit }} aria-hidden="true" />{row.mergeCommits ?? 0} merge commits
    </p>
  </div>;
}

/**
 * WS-GH-03: Contributors view of the GitHub tab. Same numbers, columns and order (Total commits
 * descending, decided by the server) as the report screen and the PDF/Excel export; the period is the
 * tab's Insights period, so both views always cover the same days.
 */
export function GitContributorsView({ workspaceId, projectId, period, repositoryId, onPeriod, onOpenCommits, onAssign }: {
  workspaceId: number;
  /** Project filter of the development insights (undefined = every project of the Workspace scope). */
  projectId?: number;
  period: GitInsightsPeriod;
  /** One synchronized repository of the project (the tab's `repo`), all when absent. */
  repositoryId?: number;
  onPeriod: (period: GitInsightsPeriod) => void;
  /** Opens the Commits view filtered by this author (GitHub login, else commit author name). */
  onOpenCommits: (author: string) => void;
  /** Opens an unmapped GitHub account in the Members view; absent when the viewer cannot assign accounts. */
  onAssign?: (contributorId: number) => void;
}) {
  const { user, activeRole } = usePermissions();
  const [search, setSearch] = useState("");
  const [membersOnly, setMembersOnly] = useState(false);
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const { from, to } = periodBounds(period);
  const query = useQuery({
    queryKey: ["git-activity", "developers", workspaceId, user.email, activeRole, projectId, from, to, repositoryId],
    queryFn: ({ signal }) => workspaceGitApi.developerActivity(workspaceId, { projectId, from, to, sourceRepositoryId: repositoryId }, signal),
    retry: false,
  });
  const all = query.data?.developers ?? [];
  const rows = all.filter(row => (!membersOnly || !row.unmapped)
    && (!deferredSearch || `${row.name} ${row.login ?? ""}`.toLowerCase().includes(deferredSearch)));
  const top = all.filter(row => totalCommits(row) > 0).slice(0, TOP);

  return <section aria-label="Contributions" className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-2 border-b pb-2">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold">Contributions</h3>
        <p className="text-[11px] text-muted-foreground">
          {from && to ? periodLabel(from, to) : "All time"} · same period as Insights · numbers match the development report
        </p>
      </div>
      <InsightsPeriodPicker period={period} onChange={onPeriod} />
    </div>

    {query.isPending ? <div role="status" aria-label="Loading contributors" className="space-y-3">
      <Skeleton className="h-48 rounded-xl" /><Skeleton className="h-64 rounded-xl" />
    </div> : query.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
      {query.error instanceof Error ? query.error.message : "Contributors could not be loaded."}
      <Button variant="ghost" size="sm" className="h-7" disabled={query.isFetching} onClick={() => void query.refetch()}>
        <RefreshCw className={query.isFetching ? "animate-spin" : undefined} />Try again
      </Button>
    </div> : all.length === 0 ? <WorkspaceEmptyState icon={Users} title="No contributors"
      description="Members and Git contributors appear here when they are available in this scope." compact /> : <>
      {/* Bar chart of the most active people: identity per bar, one value axis from zero. */}
      <section aria-label="Commits by contributor" className="rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50/40 px-4 py-2.5 dark:bg-muted/20">
          <h4 className="text-sm font-semibold">Commits by contributor{top.length === TOP && all.filter(row => totalCommits(row) > 0).length > TOP ? ` · top ${TOP}` : ""}</h4>
          <span className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px]" style={{ background: CHART_COLORS.bar }} aria-hidden="true" />Commits</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px]" style={{ background: CHART_COLORS.mergeCommit }} aria-hidden="true" />Merge commits</span>
          </span>
        </div>
        {top.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted-foreground">No commits in this period.</p>
          : <div className="px-2 py-3" style={{ height: Math.max(120, top.length * 30 + 40) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 8 }} barCategoryGap="28%" accessibilityLayer>
                <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
                <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                <YAxis type="category" dataKey="name" width={140} tickLine={false} axisLine={false}
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  tickFormatter={(value: string) => value.length > 20 ? `${value.slice(0, 19)}…` : value} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--muted)", opacity: 0.6 }} isAnimationActive={false} />
                <Bar dataKey="commits" name="Commits" stackId="total" fill={CHART_COLORS.bar} maxBarSize={18} isAnimationActive={false} />
                <Bar dataKey="mergeCommits" name="Merge commits" stackId="total" fill={CHART_COLORS.mergeCommit} maxBarSize={18}
                  radius={[0, 4, 4, 0]} stroke={CHART_COLORS.surface} strokeWidth={1} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden="true" />
          <Input aria-label="Search contributors" placeholder="Search name or GitHub login" value={search}
            onChange={event => setSearch(event.target.value)} className="h-9 pl-9" />
        </div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Checkbox checked={membersOnly} onCheckedChange={value => setMembersOnly(value === true)} />Members only
        </label>
      </div>
      {rows.length === 0 ? <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No contributor matches these filters.</p>
        : <DeveloperActivityTable key={`${deferredSearch}:${membersOnly}`} rows={rows} label="contributors"
          onSelect={row => onOpenCommits(row.login ?? row.name)}
          action={onAssign ? row => row.unmapped && row.contributorId != null
            ? <Button type="button" size="sm" variant="outline" onClick={() => onAssign(row.contributorId!)}>Assign to member</Button> : null : undefined} />}
    </>}
  </section>;
}
