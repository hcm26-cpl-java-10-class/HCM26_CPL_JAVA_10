import { Copy, Mail, MoreHorizontal, Search, Unlink } from "lucide-react";
import { useDeferredValue, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import type { GitDeveloperActivityRow } from "@/api/features/workspace-git.api";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirmdialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type {
  GitAccountActivity, GitAccountMember, GitAccountsOverview, GitUnmappedContributor,
} from "@/types/features/git-integration";
import { GitListPagination } from "@/pages/management/workspace/GitListPagination";
import { formatDateTime, formatRelative } from "../../git-integration.format";
import { clearGitHubTabParams, GITHUB_TAB } from "../../github-tab.params";
import { useAssignContributor, useUnlinkAccount } from "../../useGitIntegration";
import { Segmented } from "../activity/ActivityControls";
import { ContributorAvatar } from "../activity/ContributorAvatar";
import { AssignMemberPopover } from "./AssignMemberPopover";
import { ConnectAccountButton } from "./ConnectAccountBanner";
import { ACCOUNT_TONES, GitHubAccountChip, NotConnectedChip } from "./GitHubAccountChip";

const UNDO_MS = 6000;
const PAGE_SIZE = 15;

type MemberFilter = "all" | "members" | "unmapped" | "not-connected";

/**
 * One person of the Members view: an LMS member or an unmapped contributor, with the period numbers of the
 * development insights when they are available. Both sources describe the same people, so they are joined
 * (`developerId` = user id, `contributorId` for unmapped accounts) instead of being listed twice.
 */
interface PersonRow {
  key: string;
  member?: GitAccountMember;
  unmapped?: GitUnmappedContributor;
  activity?: GitDeveloperActivityRow;
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

/** "Whole project" for a team on the master, else the modules (two at most, then "+N"). */
function projectsLabel(member: GitAccountMember, masterId: number) {
  if (member.projects.some(project => project.id === masterId)) return "Whole project";
  const codes = member.projects.map(project => project.code ?? project.name ?? "");
  return codes.length > 2 ? `${codes.slice(0, 2).join(", ")} +${codes.length - 2}` : codes.join(", ");
}

function ActivityLine({ activity }: { activity: GitAccountActivity }) {
  const parts = [activity.commits > 0 && plural(activity.commits, "commit"),
    activity.pullRequests > 0 && plural(activity.pullRequests, "PR"),
    activity.reviews > 0 && plural(activity.reviews, "review")].filter(Boolean);
  if (parts.length === 0) return <span className="text-muted-foreground/70">No activity yet</span>;
  return <>
    <span className="tabular-nums">{parts.join(" · ")}</span>
    {activity.lastActiveAt && <> · <time dateTime={activity.lastActiveAt} title={formatDateTime(activity.lastActiveAt)}>{formatRelative(activity.lastActiveAt)}</time></>}
  </>;
}

function unmappedLabel(row: GitUnmappedContributor) {
  return row.kind === "GITHUB" ? `@${row.login ?? "github"}` : row.email ?? row.displayName ?? "Unknown";
}

/**
 * Joins the GitHub account overview with the period activity. With activity, rows follow its server order
 * (Total commits descending, as in the report and its export); people without a row in that scope follow.
 */
function joinRows(overview: GitAccountsOverview | undefined, activity: GitDeveloperActivityRow[] | undefined): PersonRow[] {
  const members = new Map((overview?.members ?? []).map(member => [member.userId, member]));
  const unmapped = new Map((overview?.unmapped ?? []).map(row => [row.contributorId, row]));
  const rows: PersonRow[] = [];
  for (const row of activity ?? []) {
    if (row.developerId != null) {
      const member = members.get(row.developerId);
      members.delete(row.developerId);
      rows.push({ key: `u${row.developerId}`, member, activity: row });
    } else {
      const contributor = row.contributorId != null ? unmapped.get(row.contributorId) : undefined;
      if (row.contributorId != null) unmapped.delete(row.contributorId);
      rows.push({ key: `c${row.contributorId ?? row.name}`, unmapped: contributor, activity: row });
    }
  }
  for (const member of members.values()) rows.push({ key: `u${member.userId}`, member });
  for (const row of unmapped.values()) rows.push({ key: `c${row.contributorId}`, unmapped: row });
  return rows;
}

function isUnmapped(row: PersonRow) {
  return !row.member && (!!row.unmapped || row.activity?.developerId == null);
}

function contributorIdOf(row: PersonRow) {
  return row.unmapped?.contributorId ?? row.activity?.contributorId ?? undefined;
}

function nameOf(row: PersonRow) {
  return row.member?.name ?? (row.unmapped ? unmappedLabel(row.unmapped) : row.activity?.name) ?? "Unknown contributor";
}

function loginOf(row: PersonRow) {
  return row.member?.github?.login ?? row.activity?.login ?? row.unmapped?.login ?? null;
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

/**
 * US-GI-06 + WS-GH-03: the Members view of the GitHub tab — one row per person. Members and the
 * contributors nobody is mapped to, each with their period contributions (when the development insights
 * are available) next to their GitHub account. A PM assigns an e-mail in two clicks with Undo in the toast;
 * only unlinking a GitHub account asks for confirmation, since the PM cannot redo it (BR4).
 */
export function MembersView({ projectId, overview, accounts, activity, activityLoading = false, onOpenCommits, highlight }: {
  projectId: number;
  overview?: GitAccountsOverview;
  /** State of the GitHub accounts request; absent when the project has no repository to map accounts for. */
  accounts?: { loading: boolean; error: boolean; onRetry: () => void };
  /** Period activity of the development insights (server order); absent when the viewer cannot read them. */
  activity?: GitDeveloperActivityRow[];
  activityLoading?: boolean;
  /** Opens the Commits view filtered by this author (GitHub login, else name). */
  onOpenCommits?: (author: string) => void;
  /** A contributor to point at (`contributor` in the URL). */
  highlight?: number;
}) {
  const location = useLocation();
  const assign = useAssignContributor(projectId);
  const unlink = useUnlinkAccount(projectId);
  const [unlinking, setUnlinking] = useState<GitAccountMember | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<MemberFilter>("all");
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const all = joinRows(overview, activity);
  const highlightIndex = highlight === undefined ? -1 : all.findIndex(row => contributorIdOf(row) === highlight);
  // Until the viewer pages, the list opens on the page of the highlighted contributor.
  const [chosenPage, setPage] = useState<number | null>(null);

  if (accounts?.loading || activityLoading) {
    return <div role="status" aria-label="Loading members" className="space-y-2 rounded-xl border p-4">
      {[0, 1, 2, 3].map(index => <Skeleton key={index} className="h-11 w-full" />)}
    </div>;
  }

  const canManage = overview?.viewer.canManage ?? false;
  const viewerId = overview?.viewer.userId;
  const hasActivity = activity !== undefined;
  const memberCount = all.filter(row => !isUnmapped(row)).length;
  const unmappedCount = all.length - memberCount;
  const notConnectedCount = all.filter(row => row.member?.member && !row.member.github).length;
  const rows = all.filter(row => {
    if (filter === "members" && isUnmapped(row)) return false;
    if (filter === "unmapped" && !isUnmapped(row)) return false;
    if (filter === "not-connected" && !(row.member?.member && !row.member.github)) return false;
    return !deferredSearch || `${nameOf(row)} ${loginOf(row) ?? ""} ${row.member?.email ?? row.unmapped?.email ?? ""}`
      .toLowerCase().includes(deferredSearch);
  });
  const highlightPage = filter === "all" && !deferredSearch && highlightIndex > 0 ? Math.floor(highlightIndex / PAGE_SIZE) : 0;
  const current = Math.min(chosenPage ?? highlightPage, Math.max(0, Math.ceil(rows.length / PAGE_SIZE) - 1));
  const changeFilter = (next: MemberFilter) => { setFilter(next); setPage(0); };
  const filters: Array<{ id: MemberFilter; label: ReactNode }> = [
    { id: "all", label: <>All <span className="tabular-nums opacity-70">{all.length}</span></> },
    { id: "members", label: <>Members <span className="tabular-nums opacity-70">{memberCount}</span></> },
    ...(unmappedCount > 0 ? [{ id: "unmapped" as const, label: <>Unmapped <span className="tabular-nums opacity-70">{unmappedCount}</span></> }] : []),
    ...(overview && notConnectedCount > 0 ? [{ id: "not-connected" as const, label: <>Not connected <span className="tabular-nums opacity-70">{notConnectedCount}</span></> }] : []),
  ];

  function inviteLink() {
    const params = clearGitHubTabParams(new URLSearchParams(location.search));
    params.set("tab", GITHUB_TAB);
    const url = `${window.location.origin}${location.pathname}?${params.toString()}`;
    navigator.clipboard?.writeText(url)
      .then(() => toast.success("Invite link copied", { description: "Send it to the member: the GitHub tab will offer to connect their account." }))
      .catch(() => toast.info("Copy this link", { description: url }));
  }

  function assignTo(row: GitUnmappedContributor, member: GitAccountMember) {
    const label = row.email ?? row.login ?? "Contributor";
    assign.mutate({ contributorId: row.contributorId, userId: member.userId }, {
      onSuccess: () => toast.success(`Assigned ${label} to ${member.name}`, {
        duration: UNDO_MS,
        action: { label: "Undo", onClick: () => assign.mutate({ contributorId: row.contributorId, userId: null }) },
      }),
    });
  }

  function removeEmail(member: GitAccountMember, contributorId: number, email: string | null) {
    assign.mutate({ contributorId, userId: null }, {
      onSuccess: () => toast.success(`Removed ${email ?? "e-mail"} from ${member.name}`, {
        duration: UNDO_MS,
        action: { label: "Undo", onClick: () => assign.mutate({ contributorId, userId: member.userId }) },
      }),
    });
  }

  function confirmUnlink() {
    if (!unlinking) return;
    const member = unlinking;
    unlink.mutate(member.userId, {
      onSuccess: () => toast.success(`Unlinked @${member.github?.login ?? "GitHub"} from ${member.name}`, {
        description: "Their activity is kept and shows as unmapped. They can connect again any time.",
      }),
      onSettled: () => setUnlinking(null),
    });
  }

  function identity(row: PersonRow) {
    const name = nameOf(row);
    const self = row.member !== undefined && row.member.userId === viewerId;
    const subtitle = row.member
      ? row.member.member ? [row.member.roles.join(", "), overview && projectsLabel(row.member, overview.master.id)].filter(Boolean).join(" · ") : "No longer in the project"
      : row.unmapped
        ? `${row.unmapped.kind === "GITHUB" ? "Unmapped GitHub account" : "Unmapped e-mail"}${row.unmapped.kind === "EMAIL" && row.unmapped.displayName ? ` · ${row.unmapped.displayName}` : ""}`
        : isUnmapped(row) ? "Unmapped GitHub account" : row.activity?.login ? `@${row.activity.login}` : null;
    const author = loginOf(row) ?? row.activity?.name ?? row.member?.name;
    return <div className="flex min-w-0 items-start gap-3">
      <ContributorAvatar login={row.member?.name ?? loginOf(row) ?? row.unmapped?.displayName ?? row.unmapped?.email ?? name} className="mt-0.5 size-8" />
      <div className="min-w-0 space-y-1">
        <p className="text-[13px]">
          {onOpenCommits && author ? <button type="button" className="text-left font-medium hover:underline" title={`Show commits by ${author}`}
            onClick={() => onOpenCommits(author)}>{name}</button> : <span className="font-medium">{name}</span>}
          {self && <span className="text-muted-foreground"> (you)</span>}
        </p>
        {subtitle && <p className={cn("text-[11px]", isUnmapped(row) ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>{subtitle}</p>}
        {row.member && <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {row.member.github
            ? <GitHubAccountChip login={row.member.github.login}
              title={`${row.member.github.source === "MANUAL" ? "Assigned" : "Connected"}${row.member.github.mappedAt ? ` ${formatDateTime(row.member.github.mappedAt)}` : ""} · applies to ${overview?.master.name ?? "the project"} and all its modules`} />
            : row.member.member && <NotConnectedChip />}
          {row.member.emails.map(email => <span key={email.contributorId} title={email.mappedByName ? `Assigned by ${email.mappedByName}` : undefined}
            className={cn("inline-flex max-w-52 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px]", ACCOUNT_TONES.neutral)}>
            <Mail className="size-3 shrink-0" aria-hidden="true" /><span className="truncate">{email.email}</span>
          </span>)}
        </div>}
        {!hasActivity && (row.member || row.unmapped) && <p className="text-[11px] text-muted-foreground">
          <ActivityLine activity={(row.member ?? row.unmapped)!.activity} />
        </p>}
      </div>
    </div>;
  }

  function actions(row: PersonRow) {
    if (!overview) return null;
    const { member, unmapped } = row;
    if (member) {
      const self = member.userId === viewerId;
      const menu = (canManage || self) && (member.github || (canManage && member.emails.length > 0));
      return <div className="flex items-center justify-end gap-1">
        {self && !member.github && member.member && overview.viewer.canConnect &&
          <ConnectAccountButton projectId={projectId} login={overview.viewer.identity?.login} variant="outline" />}
        {!member.github && member.member && !self && canManage &&
          <Button variant="ghost" size="sm" className="h-8 text-sky-700 hover:text-sky-800 dark:text-sky-300" onClick={inviteLink}>
            <Copy />Invite link
          </Button>}
        {menu && <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-8" aria-label={`Actions for ${member.name}`}><MoreHorizontal /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            {member.github && <DropdownMenuItem className="text-red-600 focus:text-red-700 dark:text-red-400" onSelect={() => setUnlinking(member)}>
              <Unlink />Unlink GitHub account
            </DropdownMenuItem>}
            {canManage && member.emails.length > 0 && <>
              {member.github && <DropdownMenuSeparator />}
              <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">Assigned e-mails</DropdownMenuLabel>
              {member.emails.map(email => <DropdownMenuItem key={email.contributorId}
                onSelect={() => removeEmail(member, email.contributorId, email.email)}>
                <Mail /><span className="truncate">Remove {email.email}</span>
              </DropdownMenuItem>)}
            </>}
          </DropdownMenuContent>
        </DropdownMenu>}
      </div>;
    }
    if (!unmapped) return null;
    if (unmapped.kind === "GITHUB") {
      return <span className="text-[11px] text-muted-foreground" title="A GitHub account is linked only by its owner, from the GitHub tab.">
        Waiting for the owner to connect
      </span>;
    }
    return canManage ? <AssignMemberPopover members={overview.members} suggestedUserId={unmapped.suggestedUserId} disabled={assign.isPending}
      onAssign={member => assignTo(unmapped, member)} /> : null;
  }

  const numeric = "text-right tabular-nums";
  const withActions = !!overview;
  return <div className="min-w-0 space-y-3">
    {accounts?.error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
      The project's GitHub accounts could not be loaded.
      <button type="button" className="font-medium text-foreground underline-offset-2 hover:underline" onClick={accounts.onRetry}>Try again</button>
    </div>}

    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-56 flex-1">
        <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden="true" />
        <Input aria-label="Search members" placeholder="Search name, GitHub login or e-mail" value={search}
          onChange={event => { setSearch(event.target.value); setPage(0); }} className="h-9 pl-9" />
      </div>
      <Segmented label="Member filter" value={filter} options={filters} onChange={changeFilter} />
      {overview && <p className="text-[11px] text-muted-foreground">
        <span className="font-semibold text-emerald-700 dark:text-emerald-300">{overview.summary.connected}</span> of {overview.summary.members} connected to GitHub
      </p>}
    </div>

    {all.length === 0 ? <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
      No members yet. Members of the project's teams and Git contributors appear here.
    </p> : rows.length === 0 ? <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
      No member matches these filters.
    </p> : <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200/80 bg-card dark:border-border">
        <Table className={hasActivity ? "min-w-[60rem]" : "min-w-[36rem]"}>
          <TableHeader><TableRow>
            <TableHead>Member</TableHead>
            {hasActivity && <>
              <TableHead className="text-right">Commits</TableHead>
              <TableHead className="text-right">Merge commits</TableHead>
              <TableHead className="text-right" aria-sort="descending">Total commits</TableHead>
              <TableHead className="text-right">PRs opened</TableHead>
              <TableHead className="text-right">PRs merged</TableHead>
              <TableHead className="text-right">Active days</TableHead>
              <TableHead>Last activity</TableHead>
            </>}
            {withActions && <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>}
          </TableRow></TableHeader>
          <TableBody>{rows.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE).map(row => {
            const stats = row.activity;
            const highlighted = highlight !== undefined && contributorIdOf(row) === highlight;
            return <TableRow key={row.key}
              ref={highlighted ? node => { node?.scrollIntoView({ block: "center" }); } : undefined}
              className={cn(row.member && !row.member.member && "opacity-70", stats?.noActivity && "text-muted-foreground",
                isUnmapped(row) && "bg-amber-50/30 dark:bg-amber-950/10",
                highlighted && "bg-sky-50/60 ring-2 ring-inset ring-sky-300 dark:bg-sky-950/30 dark:ring-sky-800")}>
              <TableCell className="min-w-64 whitespace-normal py-2.5">{identity(row)}</TableCell>
              {hasActivity && (stats ? <>
                <TableCell className={numeric}>{stats.commits}</TableCell>
                <TableCell className={numeric}>{stats.mergeCommits ?? 0}</TableCell>
                <TableCell className={cn(numeric, !stats.noActivity && "font-semibold")}
                  title={`${stats.commits} commits + ${stats.mergeCommits ?? 0} merge commits`}>{stats.commits + (stats.mergeCommits ?? 0)}</TableCell>
                <TableCell className={numeric}>{stats.pullRequests}</TableCell>
                <TableCell className={numeric}>{stats.mergedPullRequests}</TableCell>
                <TableCell className={numeric}>{stats.activeDays}</TableCell>
                <TableCell className="whitespace-nowrap text-xs">{formatDate(stats.lastActiveAt)}</TableCell>
              </> : <TableCell colSpan={7} className="text-center text-xs text-muted-foreground" title="No activity in the scope of these insights">—</TableCell>)}
              {withActions && <TableCell className="text-right">{actions(row)}</TableCell>}
            </TableRow>;
          })}</TableBody>
        </Table>
      </div>
      {rows.length > PAGE_SIZE && <GitListPagination page={current} total={rows.length} pageSize={PAGE_SIZE} onChange={setPage} label="members" />}
      {hasActivity && <p className="text-[11px] text-muted-foreground">
        Commits exclude merge commits, which are counted separately. Rows are sorted by Total commits; greyed rows had no activity.
      </p>}
    </div>}

    {overview && <ConfirmDialog open={unlinking !== null} destructive loading={unlink.isPending}
      title={unlinking?.userId === overview.viewer.userId ? "Unlink your GitHub account?" : `Unlink ${unlinking?.name}'s GitHub account?`}
      description={<>
        Commits, pull requests and reviews of <span className="font-medium">@{unlinking?.github?.login}</span> are kept and will show as unmapped.
        {unlinking?.userId !== overview.viewer.userId && " Only the member can connect it again."}
      </>}
      confirmLabel="Unlink" loadingLabel="Unlinking…" onConfirm={confirmUnlink} onCancel={() => setUnlinking(null)} />}
  </div>;
}
