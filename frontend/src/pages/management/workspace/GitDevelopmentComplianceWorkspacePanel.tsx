import { useGitActivityParam } from "./git-activity-url-context";
import { useDeferredValue, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, ClipboardCheck, GitCommitHorizontal, Link2, LoaderCircle, Play, ShieldCheck, Tags } from "lucide-react";
import { toast } from "sonner";
import { workspaceGitApi, type GitCommitValidationStatus, type GitDevelopmentRuleType, type GitComplianceOrder } from "@/api/features/workspace-git.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePermissions } from "@/hooks/usePermissions";
import type { GitInsightsPeriod } from "@/types/features/git-integration";
import { Segmented } from "@/pages/management/git-integration/components/activity/ActivityControls";
import { InsightsPeriodPicker } from "@/pages/management/git-integration/components/activity/InsightsPeriodPicker";
import { periodBounds } from "@/pages/management/git-integration/insights.utils";
import { GitDeveloperSelect } from "./GitDeveloperSelect";
import { cn } from "@/lib/utils";
import { ContributorAvatar } from "@/pages/management/git-integration/components/activity/ContributorAvatar";
import { InsightError, InsightPager, InsightPanel, KpiStrip, SummaryChip, ToolbarSearch } from "./InsightPanel";
import { INSIGHT_TONES, rateTone } from "./insight-tones";
import { LinkTaskDialog, type LinkableActivity } from "./LinkTaskDialog";
import { errorMessage, LINKABLE_STATUSES, RULE_LABEL, RULE_TONE, VALIDATION_STATUS } from "./validation-status";
import { WorkspaceEmptyState } from "./workspace.shared";

const ALL = "__all";

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}

/**
 * Saved rule validation results. WS-GH-03: the Compliance view of the GitHub tab — the latest result of each
 * enabled rule per commit, filtered by the tab's period; managers re-run the validation here and link a commit
 * whose task ID is missing or wrong. A commit opens in the tab's commit detail sheet.
 */
export function GitDevelopmentComplianceWorkspacePanel({ workspaceId, initialProjectId, period, onPeriod, canLink, onOpenCommit, onConfigureRules }: {
  workspaceId: number;
  initialProjectId?: number;
  period: GitInsightsPeriod;
  onPeriod: (period: GitInsightsPeriod) => void;
  /** The viewer may link activity to tasks (same right as in Unmapped). */
  canLink: boolean;
  /** Opens a commit (SHA) in the detail sheet. */
  onOpenCommit: (sha: string) => void;
  /** Opens the Rules view. */
  onConfigureRules: () => void;
}) {
  const { user, activeRole } = usePermissions();
  const queryClient = useQueryClient();
  const [search, setSearch] = useGitActivityParam<string>("gitComplianceSearch", "");
  const deferredSearch = useDeferredValue(search.trim());
  const [developerId, setDeveloperId] = useGitActivityParam<number | undefined>("gitComplianceDeveloperId", undefined, "number");
  const [contributorId, setContributorId] = useGitActivityParam<number | undefined>("gitComplianceContributorId", undefined, "number");
  const [ruleType, setRuleType] = useGitActivityParam<GitDevelopmentRuleType | undefined>("gitComplianceRuleType", undefined);
  const [selectedStatus, setStatus] = useGitActivityParam<GitCommitValidationStatus | undefined>("gitComplianceStatus", undefined);
  // Older shared URLs may contain this hidden filter; treat them as All results.
  const status = selectedStatus === "NOT_EVALUATED" ? undefined : selectedStatus;
  const [failedOnly, setFailedOnly] = useGitActivityParam<boolean>("gitComplianceFailedOnly", false);
  const [page, setPage] = useGitActivityParam<number>("gitCompliancePage", 0);
  const [selectedOrder, setOrder] = useGitActivityParam<GitComplianceOrder>("gitComplianceSort", "LATEST");
  const order: GitComplianceOrder = selectedOrder === "VIOLATING_COMMITS" ? selectedOrder : "LATEST";
  const [linking, setLinking] = useState<LinkableActivity>();
  const { from, to } = periodBounds(period);
  const rules = useQuery({
    queryKey: ["git-activity", "rules", workspaceId, user.email, activeRole],
    queryFn: ({ signal }) => workspaceGitApi.developmentRules(workspaceId, signal),
    retry: false,
  });
  const filters = useQuery({
    queryKey: ["git-activity", "filters", workspaceId, user.email, activeRole],
    queryFn: ({ signal }) => workspaceGitApi.activityFilters(workspaceId, undefined, signal),
    retry: false,
  });
  const enabledRules = (rules.data ?? []).filter(rule => rule.enabled);
  const query = useQuery({
    queryKey: ["git-activity", "compliance", workspaceId, user.email, activeRole, deferredSearch,
      developerId, contributorId, ruleType, status, from, to, failedOnly, page, order],
    queryFn: ({ signal }) => workspaceGitApi.complianceReport(workspaceId, {
      search: deferredSearch || undefined, developerId, contributorId, ruleType, status, from, to, failedOnly, page, size: 20, sort: order,
    }, signal),
    enabled: enabledRules.length > 0,
    retry: false,
  });
  const validate = useMutation({
    mutationFn: () => workspaceGitApi.validateAvailableGitCommits(workspaceId),
    onSuccess: async results => {
      await queryClient.invalidateQueries({ queryKey: ["git-activity", "compliance", workspaceId] });
      toast.success(`Validation finished · ${results.length} results saved.`);
    },
    onError: error => toast.error(errorMessage(error, "The validation could not run.")),
  });
  const canValidate = rules.data?.some(rule => rule.canManage) ?? false;
  const reset = (apply: () => void) => { apply(); setPage(0); };

  if (rules.isPending) return <Skeleton className="h-64 rounded-xl" />;
  if (rules.isError) return <InsightError message={errorMessage(rules.error, "The rules could not be loaded.")}
    busy={rules.isFetching} onRetry={() => void rules.refetch()} />;

  const report = query.data;
  const rows = report?.results.content ?? [];
  const violationsOf = (type: GitDevelopmentRuleType) => {
    const stats = report?.byRule[type];
    return stats ? stats.failed + stats.missing + stats.invalid + stats.outsideProject : 0;
  };
  const evaluated = Object.values(report?.byRule ?? {}).reduce((sum, stats) => sum + stats.evaluated, 0);
  const passed = Object.values(report?.byRule ?? {}).reduce((sum, stats) => sum + stats.passed, 0);
  const showViolations = (type: GitDevelopmentRuleType) => reset(() => { setRuleType(type); setFailedOnly(true); setStatus(undefined); });

  return <InsightPanel icon={ShieldCheck} tone="emerald" title="Compliance"
    description="The latest result of each enabled rule for every commit of the period. Disabled rules are not counted as passed."
    summary={report && <SummaryChip>{report.evaluatedCommits} evaluated commits</SummaryChip>}
    actions={enabledRules.length > 0 && canValidate && <Button size="sm" variant="outline" disabled={validate.isPending} onClick={() => validate.mutate()}>
      {validate.isPending ? <LoaderCircle className="animate-spin" /> : <Play />}Re-run validation
    </Button>}
    toolbar={enabledRules.length > 0 && <>
      <ToolbarSearch value={search} onChange={value => reset(() => setSearch(value))} placeholder="Search SHA, message or developer" label="Search compliance results" />
      <GitDeveloperSelect developers={filters.data?.developers ?? []}
        contributors={(filters.data?.contributors ?? []).filter(contributor => contributor.hasCommits)}
        value={{ developerId, contributorId }} label="Filter by developer" className="h-8 w-48 text-xs"
        onChange={value => reset(() => { setDeveloperId(value.developerId); setContributorId(value.contributorId); })} />
      <Select value={order} onValueChange={value => reset(() => setOrder(value as GitComplianceOrder))}>
        <SelectTrigger size="sm" aria-label="Sort compliance results" className="h-8 w-52 text-xs"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="LATEST">Latest evaluated</SelectItem>
          <SelectItem value="VIOLATING_COMMITS">Most violating commits</SelectItem></SelectContent>
      </Select>
      <Select value={ruleType ?? ALL} onValueChange={value => reset(() => setRuleType(value === ALL ? undefined : value as GitDevelopmentRuleType))}>
        <SelectTrigger size="sm" aria-label="Filter by rule" className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value={ALL}>All rules</SelectItem>
          {(Object.keys(RULE_LABEL) as GitDevelopmentRuleType[]).map(type => <SelectItem key={type} value={type}>{RULE_LABEL[type]}</SelectItem>)}</SelectContent>
      </Select>
      <Select value={status ?? ALL} onValueChange={value => reset(() => setStatus(value === ALL ? undefined : value as GitCommitValidationStatus))}>
        <SelectTrigger size="sm" aria-label="Filter by result" className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value={ALL}>All results</SelectItem>{(Object.keys(VALIDATION_STATUS) as GitCommitValidationStatus[]).filter(key => key !== "NOT_EVALUATED").map(key =>
          <SelectItem key={key} value={key}><span className={cn("size-2 rounded-full", INSIGHT_TONES[VALIDATION_STATUS[key].tone].dot)} aria-hidden="true" />{VALIDATION_STATUS[key].label}</SelectItem>)}</SelectContent>
      </Select>
      <Segmented label="Results shown" value={failedOnly ? "violations" : "all"} onChange={value => reset(() => setFailedOnly(value === "violations"))}
        options={[{ id: "all", label: "All" }, { id: "violations", label: <>Violations{report ? ` (${report.violationCount})` : ""}</> }]} />
      <InsightsPeriodPicker period={period} onChange={onPeriod} />
      <p className="w-full text-[11px] text-muted-foreground">Dates filter when commits were made, in Vietnam time. Each violating commit counts once, even if multiple rules fail.</p>
    </>}>
    {enabledRules.length === 0 ? <WorkspaceEmptyState icon={ClipboardCheck} title="No rule is enabled"
      description="Enable a rule to start validating commits. Earlier results are kept; disabled rules are not counted as passed."
      action={<Button variant="outline" size="sm" onClick={onConfigureRules}>Configure rules</Button>} compact />
      : <>
        <KpiStrip items={[
          { label: "Evaluated commits", value: report?.evaluatedCommits ?? "—", icon: GitCommitHorizontal, tone: "sky" },
          { label: "Pass rate", value: evaluated > 0 ? `${Math.round(passed / evaluated * 100)}%` : "—", hint: `${passed} of ${evaluated} results passed`,
            icon: CircleCheck, tone: evaluated > 0 ? rateTone(passed / evaluated) : "slate", emphasis: evaluated > 0,
            progress: evaluated > 0 ? passed / evaluated : undefined },
          ...(Object.keys(RULE_LABEL) as GitDevelopmentRuleType[]).map(type => {
            const active = enabledRules.some(rule => rule.type === type);
            const count = violationsOf(type);
            return { label: `${RULE_LABEL[type]} violations`, value: active ? count : <span className="text-sm text-muted-foreground">Off</span>,
              icon: type === "CONVENTIONAL_COMMIT" ? GitCommitHorizontal : Tags, tone: !active ? "slate" as const : count > 0 ? "rose" as const : "emerald" as const,
              emphasis: active && count > 0, onClick: active ? () => showViolations(type) : undefined };
          }),
        ]} />
        {query.isPending ? <div className="space-y-2"><Skeleton className="h-10 w-full" /><Skeleton className="h-40 w-full" /></div>
          : query.isError ? <InsightError message={errorMessage(query.error, "Compliance results could not be loaded.")}
            busy={query.isFetching} onRetry={() => void query.refetch()} />
          : rows.length === 0 ? <WorkspaceEmptyState icon={ClipboardCheck} title="No results"
            description="No commit of this period matches these filters, or none has been evaluated yet. Unevaluated commits are never counted as passed." compact />
          : <div className="overflow-x-auto rounded-lg border"><Table className="min-w-[56rem]">
            <TableHeader><TableRow><TableHead>Commit</TableHead><TableHead>Developer</TableHead><TableHead>Rule</TableHead>
              <TableHead>Result</TableHead><TableHead>Reason</TableHead><TableHead>Committed / evaluated</TableHead>
              {canLink && <TableHead className="text-right"><span className="sr-only">Actions</span></TableHead>}</TableRow></TableHeader>
            <TableBody>{rows.map((row, index) => {
              const linkableRow = canLink && row.ruleType === "TASK_ID" && LINKABLE_STATUSES.includes(row.status);
              const result = VALIDATION_STATUS[row.status];
              return <TableRow key={`${row.commitId}-${row.ruleType}-${index}`}>
                <TableCell className={cn("max-w-[22rem] border-l-2", INSIGHT_TONES[result.tone].accent)}>
                  <button type="button" onClick={() => onOpenCommit(row.sha)} className="block max-w-full truncate text-left font-medium hover:underline"
                    aria-label={`Details of commit ${row.sha.slice(0, 7)}`}>{row.message.split("\n")[0] || "(no message)"}</button>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">{row.sha.slice(0, 7)}</p>
                </TableCell>
                <TableCell><div className="flex items-center gap-2">
                  <ContributorAvatar login={row.developerName} className="size-6" /><div><span>{row.developerName}</span>
                    <p className="text-[11px] text-muted-foreground" title="Distinct violating commits by this author within the current filters.">
                      {row.violatingCommits ?? 0} violating {(row.violatingCommits ?? 0) === 1 ? "commit" : "commits"}
                    </p></div>
                </div></TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  <span className={cn("inline-flex items-center gap-1.5 font-medium", INSIGHT_TONES[RULE_TONE[row.ruleType]].text)}>
                    {row.ruleType === "CONVENTIONAL_COMMIT" ? <GitCommitHorizontal className="size-3.5" aria-hidden="true" /> : <Tags className="size-3.5" aria-hidden="true" />}
                    {RULE_LABEL[row.ruleType]}
                  </span>
                  <span className="text-muted-foreground"> · v{row.ruleVersion}</span>
                </TableCell>
                <TableCell><Badge variant="outline" className={cn("gap-1.5", result.className)}>
                  <span className={cn("size-1.5 rounded-full", INSIGHT_TONES[result.tone].dot)} aria-hidden="true" />{result.label}
                </Badge></TableCell>
                <TableCell className="min-w-56 text-sm">{row.reason}{row.details && <p className="mt-1 whitespace-pre-line text-xs text-muted-foreground">{row.details}</p>}</TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                  <span>Committed {formatDate(row.committedAt)}</span>
                  <span className="mt-1 block text-[11px]">Evaluated {formatDate(row.evaluatedAt)}</span>
                </TableCell>
                {canLink && <TableCell className="text-right">{linkableRow && <Button size="sm" variant="outline"
                  onClick={() => setLinking({ type: "COMMIT", id: row.commitId, title: row.message.split("\n")[0] || "(no message)",
                    reference: row.sha.slice(0, 7), reason: row.reason })}><Link2 />Link task</Button>}</TableCell>}
              </TableRow>;
            })}</TableBody>
          </Table></div>}
        {report && <InsightPager page={page} totalPages={report.results.totalPages} totalElements={report.results.totalElements}
          busy={query.isFetching} onPage={setPage} label="Compliance results" />}
      </>}
    <LinkTaskDialog workspaceId={workspaceId} activity={linking} initialProjectId={initialProjectId} onClose={() => setLinking(undefined)} />
  </InsightPanel>;
}
