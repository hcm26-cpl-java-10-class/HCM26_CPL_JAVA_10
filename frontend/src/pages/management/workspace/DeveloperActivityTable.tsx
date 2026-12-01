import { useState, type ReactNode } from "react";
import type { GitDeveloperActivityRow } from "@/api/features/workspace-git.api";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { GitListPagination } from "./GitListPagination";
import { totalCommits } from "./developer-activity";

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

/**
 * WS-GH-03: the developer table of the Contributors view and the report screen — same columns as the
 * PDF/Excel export. Rows arrive sorted by Total commits from the server, so the three always agree.
 * An unmapped GitHub account is labelled next to its name; a row without activity is greyed out.
 */
export function DeveloperActivityTable({ rows, pageSize = 10, page: controlledPage, onPageChange, onSelect, action, label = "developers" }: {
  rows: GitDeveloperActivityRow[];
  pageSize?: number;
  page?: number;
  onPageChange?: (page: number) => void;
  /** Click on a name (e.g. to open the commits of that person). */
  onSelect?: (row: GitDeveloperActivityRow) => void;
  /** Extra trailing cell (e.g. "Assign to member" for an unmapped account). */
  action?: (row: GitDeveloperActivityRow) => ReactNode;
  label?: string;
}) {
  const [localPage, setLocalPage] = useState(0);
  const page = controlledPage ?? localPage;
  const setPage = onPageChange ?? setLocalPage;
  const current = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1));
  const numeric = "text-right tabular-nums";
  return <div className="space-y-2">
    <div className="overflow-x-auto rounded-md border">
      <Table className="min-w-[52rem]">
        <TableHeader><TableRow>
          <TableHead>Developer</TableHead>
          <TableHead className="text-right">Commits</TableHead>
          <TableHead className="text-right">Merge commits</TableHead>
          <TableHead className="text-right" aria-sort="descending">Total commits</TableHead>
          <TableHead className="text-right">PRs opened</TableHead>
          <TableHead className="text-right">PRs merged</TableHead>
          <TableHead className="text-right">Active days</TableHead>
          <TableHead>Last activity</TableHead>
          {action && <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>}
        </TableRow></TableHeader>
        <TableBody>{rows.slice(current * pageSize, current * pageSize + pageSize).map(row => {
          const name = row.name || "Unknown contributor";
          return <TableRow key={`${row.developerId ?? "unmapped"}-${row.contributorId ?? "unknown"}`}
            className={cn(row.noActivity && "text-muted-foreground")}>
            <TableCell className="min-w-0">
              {onSelect ? <button type="button" className="text-left font-medium hover:underline" onClick={() => onSelect(row)}
                title={`Show commits by ${row.login ?? name}`}>{name}</button> : <span className="font-medium">{name}</span>}
              {row.unmapped && <span className="ml-1.5 text-xs text-amber-700 dark:text-amber-300">(unmapped GitHub account)</span>}
              {row.login && <span className="block text-xs text-muted-foreground">@{row.login}</span>}
            </TableCell>
            <TableCell className={numeric}>{row.commits}</TableCell>
            <TableCell className={numeric}>{row.mergeCommits ?? 0}</TableCell>
            <TableCell className={cn(numeric, !row.noActivity && "font-semibold")}
              title={`${row.commits} commits + ${row.mergeCommits ?? 0} merge commits`}>{totalCommits(row)}</TableCell>
            <TableCell className={numeric}>{row.pullRequests}</TableCell>
            <TableCell className={numeric}>{row.mergedPullRequests}</TableCell>
            <TableCell className={numeric}>{row.activeDays}</TableCell>
            <TableCell className="whitespace-nowrap text-xs">{formatDate(row.lastActiveAt)}</TableCell>
            {action && <TableCell className="text-right">{action(row)}</TableCell>}
          </TableRow>;
        })}</TableBody>
      </Table>
    </div>
    {rows.length > pageSize && <GitListPagination page={current} total={rows.length} pageSize={pageSize} onChange={setPage} label={label} />}
    <p className="text-[11px] text-muted-foreground">Commits exclude merge commits, which are counted separately. Rows are sorted by Total commits; greyed rows had no activity.</p>
  </div>;
}
