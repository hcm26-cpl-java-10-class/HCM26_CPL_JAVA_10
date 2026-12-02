import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, ChevronDown, ChevronUp, CircleAlert, CircleCheck, ClipboardCheck, GitMerge, GitPullRequest,
  GitPullRequestArrow, GitPullRequestClosed, Hourglass, MessageSquare, MessagesSquare, RefreshCw, Timer, X, type LucideIcon } from "lucide-react";
import { workspaceGitApi, type GitCodeReviewAnalytics } from "@/api/features/workspace-git.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import type { GitPullRequestState } from "@/types/features/git-integration";
import { ContributorAvatar } from "@/pages/management/git-integration/components/activity/ContributorAvatar";
import { pullRequestDot } from "@/pages/management/git-integration/components/git-integration.styles";
import { GitListPagination } from "./GitListPagination";
import { Kpi, RatioBar, ToneIcon } from "./InsightPanel";
import { INSIGHT_TONES, type InsightTone } from "./insight-tones";
import { DateRangeFilter } from "@/pages/management/git-integration/components/activity/DateRangeFilter";

const ALL = "__all";

function formatHours(hours: number | null | undefined) {
  if (hours == null || !Number.isFinite(hours)) return "—";
  const format = (value: number) => new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 }).format(value);
  if (hours < 1) return `${format(hours * 60)} min`;
  if (hours < 48) return `${format(hours)} h`;
  return `${format(hours / 24)} d`;
}

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function Figure({ label, value, hint, icon, tone }: { label: string; value: number | string; hint?: string; icon: LucideIcon; tone: InsightTone }) {
  return <Kpi item={{ label, value, hint, icon, tone }} />;
}

/** WS-GH-03: hue of a review outcome — the same in the figures, the ratio bars and the review badges. */
const REVIEW_TONE: Record<string, InsightTone> = { APPROVED: "emerald", CHANGES_REQUESTED: "rose", COMMENTED: "sky" };

function reviewSegments(item: { approved: number; changesRequested: number; commented: number }) {
  return [
    { value: item.approved, tone: "emerald" as const, label: "approved" },
    { value: item.changesRequested, tone: "rose" as const, label: "changes requested" },
    { value: item.commented, tone: "sky" as const, label: "commented" },
  ];
}

function ToneDot({ tone }: { tone: InsightTone }) {
  return <span className={cn("size-2 shrink-0 rounded-full", INSIGHT_TONES[tone].dot)} aria-hidden="true" />;
}

function Failure({ message, onRetry, busy }: { message: string; onRetry: () => void; busy: boolean }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm text-muted-foreground">
    {message}
    <Button variant="ghost" size="sm" className="h-7" disabled={busy} onClick={onRetry}><RefreshCw className={busy ? "animate-spin" : undefined} />Try again</Button>
  </div>;
}

/**
 * WS-GH-03: totals of the project's pull requests above the PR list of the GitHub tab: created, still open,
 * merged, closed without merge and the average time to merge. Follows the list's creation dates.
 */
export function PullRequestSummaryStrip({ workspaceId, projectId, repositoryId, from, to }: {
  workspaceId: number;
  projectId?: number;
  repositoryId?: number;
  from?: string;
  to?: string;
}) {
  const { user, activeRole } = usePermissions();
  const [showDevelopers, setShowDevelopers] = useState(false);
  const query = useQuery({
    queryKey: ["git-activity", "pull-request-analytics", workspaceId, user.email, activeRole, projectId, repositoryId, from, to],
    queryFn: ({ signal }) => workspaceGitApi.pullRequestAnalytics(workspaceId, { projectId, sourceRepositoryId: repositoryId, from, to }, signal),
    retry: false,
  });
  if (query.isPending) return <div role="status" aria-label="Loading pull request summary" className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-5">
    {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-14" />)}
  </div>;
  if (query.isError) return <Failure message="The pull request summary could not be loaded." busy={query.isFetching} onRetry={() => void query.refetch()} />;
  const data = query.data;
  if (!data || data.total === 0) return null;
  return <section aria-label="Pull request summary" className="space-y-2 border-b px-4 py-3 sm:px-5">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      <Figure label="Total PRs" value={data.total} icon={GitPullRequest} tone="slate" />
      <Figure label="Open" value={data.open} icon={GitPullRequestArrow} tone="emerald" />
      <Figure label="Merged" value={data.merged} icon={GitMerge} tone="violet" />
      <Figure label="Closed without merge" value={data.closedWithoutMerge} icon={GitPullRequestClosed} tone="rose" />
      <Figure label="Avg merge time" value={formatHours(data.averageMergeHours)} icon={Timer} tone="teal"
        hint="Average time from opening to merging, over merged pull requests" />
    </div>
    {data.developers.length > 0 && <div className="space-y-1.5">
      <Button type="button" variant="ghost" size="sm" className="h-7 px-1.5 text-xs" aria-expanded={showDevelopers}
        onClick={() => setShowDevelopers(value => !value)}>
        {showDevelopers ? <ChevronUp /> : <ChevronDown />}PRs by developer
      </Button>
      {showDevelopers && <ul className="flex flex-wrap gap-1.5" aria-label="Pull requests by developer">
        {data.developers.map(developer => <li key={`${developer.developerId ?? "unmapped"}-${developer.contributorId ?? "unknown"}`}
          className="inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs">
          <ContributorAvatar login={developer.login ?? developer.name} className="size-4" />
          <span className="max-w-48 truncate">{developer.name}{developer.login ? ` (@${developer.login})` : ""}</span>
          <span className="font-semibold tabular-nums">{developer.total}</span>
          <span className="text-violet-700 dark:text-violet-300">· {developer.merged} merged</span>
        </li>)}
      </ul>}
    </div>}
  </section>;
}

/**
 * WS-GH-03: Code review view of the GitHub tab (formerly Git Activity › Code reviews): review outcomes and
 * first response time, filtered by reviewer and review dates like before. A reviewed pull request opens in
 * the Pull requests view.
 */
export function CodeReviewView({ workspaceId, projectId, repositoryId, reviewer, from, to, onChange, onOpenPullRequest }: {
  workspaceId: number;
  projectId?: number;
  repositoryId?: number;
  /** `u:<userId>` (member) or `c:<contributorId>` (unmapped GitHub account). */
  reviewer?: string;
  from?: string;
  to?: string;
  onChange: (patch: { reviewer?: string; from?: string; to?: string }) => void;
  onOpenPullRequest: (number: number) => void;
}) {
  const { user, activeRole } = usePermissions();
  const developerId = reviewer?.startsWith("u:") ? Number(reviewer.slice(2)) : undefined;
  const contributorId = reviewer?.startsWith("c:") ? Number(reviewer.slice(2)) : undefined;
  const query = useQuery({
    queryKey: ["git-activity", "review-analytics", workspaceId, user.email, activeRole, projectId, repositoryId, developerId, contributorId, from, to],
    queryFn: ({ signal }) => workspaceGitApi.codeReviewAnalytics(workspaceId,
      { projectId, sourceRepositoryId: repositoryId, developerId, contributorId, from, to }, signal),
    retry: false,
  });
  // Reviewer options: everyone who reviewed in the period, whatever reviewer is selected.
  const options = useQuery({
    queryKey: ["git-activity", "reviewer-options", workspaceId, user.email, activeRole, projectId, repositoryId, from, to],
    queryFn: ({ signal }) => workspaceGitApi.codeReviewAnalytics(workspaceId, { projectId, sourceRepositoryId: repositoryId, from, to }, signal),
    retry: false,
  });
  const reviewers = options.data?.reviewers ?? [];
  const data = query.data;
  return <section aria-label="Code review" className="min-w-0 space-y-4 rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex items-start gap-3">
          <ToneIcon icon={ClipboardCheck} tone="violet" />
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold">Code review
              {data && <Badge variant="outline" className="font-normal">{data.totalReviews} reviews</Badge>}</h3>
            <p className="mt-1 text-[11px] text-muted-foreground">Submitted, non-dismissed reviews from people other than the PR author. First response runs from PR creation to the earliest valid review.</p>
          </div>
        </div>
      </div>
      <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-2">
        <Select value={reviewer ?? ALL} onValueChange={value => onChange({ reviewer: value === ALL ? undefined : value })}>
          <SelectTrigger size="sm" aria-label="Filter by reviewer" className="h-8 w-52 text-xs"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>All reviewers</SelectItem>
            {reviewers.map(item => {
              const value = item.developerId != null ? `u:${item.developerId}` : `c:${item.contributorId}`;
              return <SelectItem key={value} value={value}>{item.name}{item.login ? ` (@${item.login})` : ""}{item.developerId == null ? " · unmapped" : ""}</SelectItem>;
            })}
          </SelectContent>
        </Select>
        <DateRangeFilter label="Reviewed" from={from} to={to} onChange={onChange} />
        {(reviewer || from) && <Button variant="ghost" size="sm" className="h-8 text-xs"
          onClick={() => onChange({ reviewer: undefined, from: undefined, to: undefined })}><X />Reset</Button>}
      </div>
    </div>
    {query.isPending ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-14" />)}</div>
      : query.isError ? <Failure message="Code review analytics could not be loaded." busy={query.isFetching} onRetry={() => void query.refetch()} />
      : !data || data.totalReviews === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No submitted reviews match these filters. Pending, dismissed and self reviews are not counted.</p>
      : <>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Figure label="Total reviews" value={data.totalReviews} icon={MessagesSquare} tone="violet" />
          <Figure label="Approved" value={data.approved} icon={CircleCheck} tone="emerald" />
          <Figure label="Changes requested" value={data.changesRequested} icon={CircleAlert} tone="rose" />
          <Figure label="Commented" value={data.commented} icon={MessageSquare} tone="sky" />
          <Figure label="First response · avg" value={formatHours(data.averageFirstResponseHours)} icon={Timer} tone="teal"
            hint={`${data.reviewedPullRequests} PRs with valid response timestamps`} />
          <Figure label="First response · median" value={formatHours(data.medianFirstResponseHours)} icon={Hourglass} tone="teal"
            hint={`${data.reviewedPullRequests} PRs with valid response timestamps`} />
        </div>
        <div className="space-y-1.5">
          <RatioBar segments={reviewSegments(data)} label="Review outcomes" className="h-2" />
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            {reviewSegments(data).map(segment => <span key={segment.label} className="inline-flex items-center gap-1.5">
              <ToneDot tone={segment.tone} />{segment.label} · <span className="font-medium tabular-nums text-foreground">
                {data.totalReviews > 0 ? Math.round(segment.value / data.totalReviews * 100) : 0}%</span>
            </span>)}
          </p>
        </div>
        <ReviewerList workspaceId={workspaceId} reviewers={data.reviewers} onOpenPullRequest={onOpenPullRequest} />
      </>}
  </section>;
}

type Reviewer = GitCodeReviewAnalytics["reviewers"][number];
type ReviewedPullRequest = Reviewer["pullRequests"][number];

const STATE_STYLE: Record<string, string> = {
  OPEN: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300",
  MERGED: "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-300",
  CLOSED: "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300",
};

function ReviewerList({ workspaceId, reviewers, onOpenPullRequest }: {
  workspaceId: number;
  reviewers: Reviewer[];
  onOpenPullRequest: (number: number) => void;
}) {
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<number[]>([]);
  const [preview, setPreview] = useState<{ pr: ReviewedPullRequest; reviewer: Reviewer }>();
  const current = Math.min(page, Math.max(0, Math.ceil(reviewers.length / 6) - 1));
  if (!reviewers.length) return null;
  return <div className="space-y-2">
    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reviews by reviewer</h4>
    <div className="grid gap-2 lg:grid-cols-2">{reviewers.slice(current * 6, current * 6 + 6).map(reviewer => {
      const open = expanded.includes(reviewer.contributorId);
      const listed = open ? reviewer.pullRequests : reviewer.pullRequests.slice(0, 3);
      return <section key={reviewer.contributorId} aria-label={`Reviews by ${reviewer.name}`} className="space-y-2.5 rounded-lg border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <ContributorAvatar login={reviewer.login ?? reviewer.name} className="size-7" />
            <p className="min-w-0 font-medium">{reviewer.name}{reviewer.login && <span className="ml-1 text-xs text-muted-foreground">@{reviewer.login}</span>}
              {reviewer.developerId == null && <span className="ml-1.5 text-xs text-amber-700 dark:text-amber-300">(unmapped GitHub account)</span>}</p>
          </div>
          <Badge variant="outline" className={INSIGHT_TONES.violet.soft}>{reviewer.reviews} reviews</Badge>
        </div>
        <RatioBar segments={reviewSegments(reviewer)} label={`Review outcomes of ${reviewer.name}`} />
        <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><ToneDot tone="emerald" />Approved <span className="font-semibold text-foreground">{reviewer.approved}</span></span>
          <span className="inline-flex items-center gap-1.5"><ToneDot tone="rose" />Changes <span className="font-semibold text-foreground">{reviewer.changesRequested}</span></span>
          <span className="inline-flex items-center gap-1.5"><ToneDot tone="sky" />Commented <span className="font-semibold text-foreground">{reviewer.commented}</span></span>
        </p>
        <ul className="space-y-1">{listed.map(pr => <li key={pr.id}>
          {/* WS-GH-03: a click previews the pull request; "View details" opens it in the Pull requests view. */}
          <button type="button" onClick={() => setPreview({ pr, reviewer })}
            className="flex w-full items-center justify-between gap-2 rounded-md bg-muted/40 px-2 py-1.5 text-left text-xs hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`Preview pull request #${pr.number}: ${pr.title}`}>
            <span className="flex min-w-0 items-center gap-2">
              <span className={cn("size-2 shrink-0 rounded-full", pullRequestDot(pr.state as GitPullRequestState))} title={pr.state} aria-hidden="true" />
              <span className="min-w-0 truncate font-medium">#{pr.number} · {pr.title}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 tabular-nums text-teal-700 dark:text-teal-300" title="First response time">
              <Timer className="size-3" aria-hidden="true" />{formatHours(pr.responseHours)}</span>
          </button>
        </li>)}</ul>
        {reviewer.pullRequests.length > 3 && <Button type="button" variant="ghost" size="sm" className="h-7 px-1.5 text-[11px]" aria-expanded={open}
          onClick={() => setExpanded(value => open ? value.filter(id => id !== reviewer.contributorId) : [...value, reviewer.contributorId])}>
          {open ? <ChevronUp /> : <ChevronDown />}{open ? "Show fewer" : `Show all ${reviewer.pullRequests.length} reviewed PRs`}
        </Button>}
      </section>;
    })}</div>
    {reviewers.length > 6 && <GitListPagination page={current} total={reviewers.length} pageSize={6} onChange={setPage} label="reviewers" />}
    <ReviewedPullRequestPreview workspaceId={workspaceId} preview={preview} onClose={() => setPreview(undefined)}
      onViewDetails={number => { setPreview(undefined); onOpenPullRequest(number); }} />
  </div>;
}

/**
 * WS-GH-03: quick look at a reviewed pull request from the Code review view — state, author, branches, the
 * reviewer's response time, linked tasks and submitted reviews. "View details" opens the full pull request.
 */
function ReviewedPullRequestPreview({ workspaceId, preview, onClose, onViewDetails }: {
  workspaceId: number;
  preview?: { pr: ReviewedPullRequest; reviewer: Reviewer };
  onClose: () => void;
  onViewDetails: (number: number) => void;
}) {
  const { user, activeRole } = usePermissions();
  const pr = preview?.pr;
  const details = useQuery({
    queryKey: ["git-activity", "pull-request", workspaceId, user.email, activeRole, pr?.id],
    queryFn: ({ signal }) => workspaceGitApi.pullRequest(workspaceId, pr!.id, signal),
    enabled: pr != null,
    retry: false,
  });
  const data = details.data;
  const reviewerLogin = preview?.reviewer.login?.toLowerCase();
  const reviews = data?.reviews ?? [];
  const byReviewer = reviewerLogin ? reviews.filter(review => review.reviewerLogin?.toLowerCase() === reviewerLogin) : [];
  return <Dialog open={pr != null} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
      {pr && preview && <>
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6 text-base">
            <span className="break-words">#{pr.number} · {pr.title}</span>
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={STATE_STYLE[pr.state] ?? ""}>{pr.state}</Badge>
            {data?.draft && <Badge variant="outline">Draft</Badge>}
            <span>Reviewed by {preview.reviewer.name}</span>
          </DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">Author</dt>
          <dd className="break-words">{details.isPending ? <Skeleton className="h-4 w-32" /> : data ? `${data.authorName}${data.authorLogin ? ` (@${data.authorLogin})` : ""}` : "—"}</dd>
          <dt className="text-muted-foreground">Branches</dt>
          <dd className="break-all font-mono text-xs">{details.isPending ? <Skeleton className="h-4 w-40" /> : data ? `${data.sourceBranch} → ${data.targetBranch}` : "—"}</dd>
          <dt className="text-muted-foreground">Created</dt><dd>{formatDate(pr.createdAt)}</dd>
          <dt className="text-muted-foreground">First review</dt><dd>{formatDate(pr.firstReviewAt)}</dd>
          <dt className="text-muted-foreground">Response time</dt><dd className="tabular-nums">{formatHours(pr.responseHours)}</dd>
          {data?.mergedAt && <><dt className="text-muted-foreground">Merged</dt><dd>{formatDate(data.mergedAt)}</dd></>}
        </dl>
        {details.isError ? <p role="alert" className="text-sm text-muted-foreground">More details could not be loaded.
          <Button variant="link" size="sm" className="h-auto px-1" onClick={() => void details.refetch()}>Retry</Button></p>
          : data && <>
            {data.body && <p className="line-clamp-4 whitespace-pre-wrap break-words rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground">{data.body}</p>}
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Linked tasks</h3>
              {data.tasks.length === 0 ? <p className="text-sm text-muted-foreground">No task is linked.</p>
                : <div className="flex flex-wrap gap-1.5">{data.tasks.slice(0, 4).map(task =>
                  <Badge key={task.taskId} variant="outline" className="max-w-full truncate font-normal">{task.title}</Badge>)}
                  {data.tasks.length > 4 && <span className="text-xs text-muted-foreground">+{data.tasks.length - 4} more</span>}</div>}
            </section>
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Reviews {reviews.length > 0 && <span className="font-normal normal-case">· {reviews.length} in total{byReviewer.length > 0 ? `, ${byReviewer.length} by ${preview.reviewer.name}` : ""}</span>}
              </h3>
              {reviews.length === 0 ? <p className="text-sm text-muted-foreground">No submitted reviews.</p>
                : <ul className="space-y-1">{(byReviewer.length > 0 ? byReviewer : reviews).slice(0, 3).map(review => <li key={review.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs">
                  <span>{review.reviewerName}{review.reviewerLogin && <span className="text-muted-foreground"> @{review.reviewerLogin}</span>}</span>
                  <span className="flex items-center gap-2"><Badge variant="outline" className={cn("text-[10px]", REVIEW_TONE[review.state] && INSIGHT_TONES[REVIEW_TONE[review.state]].soft)}>{review.state.replaceAll("_", " ")}</Badge>
                    <span className="text-muted-foreground">{formatDate(review.submittedAt)}</span></span>
                </li>)}</ul>}
            </section>
          </>}
        <DialogFooter className="gap-2 sm:justify-between">
          {pr.htmlUrl ? <Button asChild variant="outline" size="sm">
            <a href={pr.htmlUrl} target="_blank" rel="noreferrer">Open on GitHub<ArrowUpRight className="size-3.5" /></a>
          </Button> : <span />}
          <Button size="sm" onClick={() => onViewDetails(pr.number)}>View details<ArrowRight className="size-3.5" /></Button>
        </DialogFooter>
      </>}
    </DialogContent>
  </Dialog>;
}
