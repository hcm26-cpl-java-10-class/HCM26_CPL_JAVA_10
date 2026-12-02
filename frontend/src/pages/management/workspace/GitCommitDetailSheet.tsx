import { useQuery } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { ExternalLink, GitMerge } from "lucide-react";
import { workspaceGitApi, type GitCommitRuleResult } from "@/api/features/workspace-git.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import { GitLinkedTasks } from "./GitDetailLists";
import { RULE_LABEL, VALIDATION_STATUS } from "./validation-status";


function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function RuleResult({ result }: { result: GitCommitRuleResult }) {
  const status = VALIDATION_STATUS[result.status];
  return <section aria-label={`${RULE_LABEL[result.type]} result`} className="space-y-1.5 rounded-lg border p-3">
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="outline" className={status.className}>{status.label}</Badge>
      <span className="text-sm font-medium">{RULE_LABEL[result.type]} · v{result.ruleVersion}</span>
      <span className="ml-auto text-[11px] text-muted-foreground">evaluated {formatDate(result.evaluatedAt)}</span>
    </div>
    <p className="text-sm">{result.reason}</p>
    {result.details && <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{result.details}</p>}
  </section>;
}

/**
 * WS-GH-03: a commit of the GitHub tab with its linked tasks and its development rule results (what the
 * Git Activity commit dialog and the Compliance dialog used to show). Opened by `commit=<sha>` in the URL.
 */
export function GitCommitDetailSheet({ workspaceId, sha, repositoryId, onClose }: {
  workspaceId: number;
  sha?: string;
  /** Synchronized repository of the commit when known; otherwise the SHA is looked up in the project. */
  repositoryId?: number;
  onClose: () => void;
}) {
  const { user, activeRole } = usePermissions();
  const query = useQuery({
    queryKey: ["git-activity", "commit-by-source", workspaceId, user.email, activeRole, repositoryId, sha],
    queryFn: ({ signal }) => workspaceGitApi.commitBySource(workspaceId, repositoryId, sha!, signal),
    enabled: sha != null,
    retry: false,
  });
  const notProjected = query.isError && isAxiosError(query.error) && query.error.response?.status === 404;
  const data = query.data;
  return <Sheet open={sha != null} onOpenChange={open => { if (!open) onClose(); }}>
    <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-lg">
      <SheetHeader className="border-b">
        <SheetTitle>Commit details</SheetTitle>
        <SheetDescription className="break-all font-mono text-xs">{sha}</SheetDescription>
      </SheetHeader>
      <div className="space-y-5 p-4">
        {query.isPending ? <div className="space-y-3"><Skeleton className="h-6 w-3/4" /><Skeleton className="h-20" /><Skeleton className="h-24" /></div>
          : notProjected ? <p role="status" className="rounded-lg border border-dashed px-3 py-4 text-sm text-muted-foreground">
            This commit is still being prepared for validation. Try again in a few seconds.
            <Button variant="link" size="sm" className="h-auto px-1" onClick={() => void query.refetch()}>Retry</Button>
          </p>
          : query.isError ? <div role="alert" className="space-y-2 text-sm text-destructive">
            <p>The commit could not be loaded.</p>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>Retry</Button>
          </div>
          : data && <>
            <section className="space-y-2">
              <p className="whitespace-pre-wrap break-words text-sm font-medium">{data.commit.message}</p>
              <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">Author</dt>
                <dd className="break-words">{data.commit.authorName}{data.commit.authorLogin ? ` (@${data.commit.authorLogin})` : ""}</dd>
                <dt className="text-muted-foreground">Committed</dt><dd>{formatDate(data.commit.committedAt)}</dd>
                <dt className="text-muted-foreground">Branch</dt><dd className="break-all font-mono text-xs">{data.commit.branch ?? "—"}</dd>
                <dt className="text-muted-foreground">Repository</dt><dd className="break-all">{data.commit.repositoryName}</dd>
              </dl>
            </section>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Development rules</h3>
              {data.mergeCommit ? <p className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
                <GitMerge className="size-4 shrink-0" aria-hidden="true" />Merge commits are not checked by development rules.
              </p> : !data.rulesEnabled ? <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
                No rule is enabled. A manager can enable rules in the Rules view.
              </p> : data.validations.length === 0 ? <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
                Not evaluated yet. Results appear after the next validation run.
              </p> : <div className="space-y-2">{data.validations.map(result => <RuleResult key={result.type} result={result} />)}</div>}
            </section>
            <section className="space-y-2">
              <h3 className="text-sm font-semibold">Linked tasks</h3>
              <GitLinkedTasks key={data.commit.id} tasks={data.commit.tasks} />
            </section>
            {data.commit.htmlUrl && <Button asChild variant="outline" size="sm">
              <a href={data.commit.htmlUrl} target="_blank" rel="noreferrer">View on GitHub<ExternalLink className="size-3.5" /></a>
            </Button>}
          </>}
      </div>
    </SheetContent>
  </Sheet>;
}
