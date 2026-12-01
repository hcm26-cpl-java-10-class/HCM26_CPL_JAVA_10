import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, GitCommitHorizontal, Info, LoaderCircle, Plus, RotateCcw, Save, Settings2, Tags, X } from "lucide-react";
import { toast } from "sonner";
import { workspaceGitApi, type GitDevelopmentRule, type GitDevelopmentRuleType } from "@/api/features/workspace-git.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { usePermissions } from "@/hooks/usePermissions";
import { InsightError, InsightPanel, SummaryChip } from "./InsightPanel";
import { errorMessage, RULE_LABEL } from "./validation-status";

type RuleInput = Pick<GitDevelopmentRule, "type" | "enabled" | "allowedCommitTypes" | "scopeRequired" | "taskKeyPattern">;

/**
 * WS-GH-03: Rules view of the GitHub tab — how commit messages are checked. Saving offers to re-run the
 * validation, whose results are in the Compliance view; each rule shows its current pass rate.
 */
export function GitDevelopmentRulesWorkspacePanel({ workspaceId, onOpenCompliance }: {
  workspaceId: number;
  /** Opens the Compliance view, filtered by a rule when given. */
  onOpenCompliance: (rule?: GitDevelopmentRuleType) => void;
}) {
  const { user, activeRole } = usePermissions();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["git-activity", "rules", workspaceId, user.email, activeRole],
    queryFn: ({ signal }) => workspaceGitApi.developmentRules(workspaceId, signal),
    retry: false,
  });
  const anyEnabled = query.data?.some(rule => rule.enabled) ?? false;
  // Current results of every rule (no filter), for the pass rate of each card.
  const summary = useQuery({
    queryKey: ["git-activity", "compliance", workspaceId, user.email, activeRole, "rule-summary"],
    queryFn: ({ signal }) => workspaceGitApi.complianceReport(workspaceId, { page: 0, size: 1 }, signal),
    enabled: anyEnabled,
    retry: false,
  });
  const validate = useMutation({
    mutationFn: () => workspaceGitApi.validateAvailableGitCommits(workspaceId),
    onSuccess: async results => {
      await queryClient.invalidateQueries({ queryKey: ["git-activity", "compliance", workspaceId] });
      toast.success(`Validation finished · ${results.length} results saved.`);
      onOpenCompliance();
    },
    onError: error => toast.error(errorMessage(error, "The validation could not run.")),
  });
  const save = useMutation({
    mutationFn: (input: RuleInput) => workspaceGitApi.saveDevelopmentRule(workspaceId, input),
    onSuccess: async saved => {
      await queryClient.invalidateQueries({ queryKey: ["git-activity", "rules", workspaceId] });
      toast.success(`${RULE_LABEL[saved.type]} rule saved.`, saved.enabled ? {
        description: "Existing commits keep their previous results until the validation runs again.",
        action: { label: "Re-run validation", onClick: () => validate.mutate() },
      } : undefined);
    },
  });
  const canManage = query.data?.some(rule => rule.canManage) ?? false;

  return <InsightPanel icon={Settings2} title="Rules"
    description="How commit messages are checked. Rules only feed the compliance results: they never block a push or a merge on GitHub, and merge commits are not checked."
    summary={<SummaryChip>Shared by the master project and its modules</SummaryChip>}>
    {query.data && !canManage && <p className="flex items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
      <Info className="size-4 shrink-0" aria-hidden="true" />Only the master project manager can edit these rules.
    </p>}
    {query.isPending ? <div className="grid gap-4 xl:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
      : query.isError ? <InsightError message={errorMessage(query.error, "The rules could not be loaded.")} busy={query.isFetching}
        onRetry={() => void query.refetch()} />
      : <div className="grid gap-4 xl:grid-cols-2">{(query.data ?? []).map(rule => {
        const stats = summary.data?.byRule[rule.type];
        return <RuleEditor key={`${rule.type}:${rule.version}`} rule={rule} saving={save.isPending && save.variables?.type === rule.type}
          error={save.variables?.type === rule.type && save.isError ? errorMessage(save.error, "The rule could not be saved.") : null}
          passRate={rule.enabled && stats && stats.evaluated > 0 ? { passed: stats.passed, evaluated: stats.evaluated } : undefined}
          onViewResults={() => onOpenCompliance(rule.type as GitDevelopmentRuleType)}
          onSave={input => save.mutate(input)} />;
      })}</div>}
  </InsightPanel>;
}

const TYPE_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

function RuleEditor({ rule, saving, error, passRate, onViewResults, onSave }: {
  rule: GitDevelopmentRule;
  saving: boolean;
  error: string | null;
  passRate?: { passed: number; evaluated: number };
  onViewResults: () => void;
  onSave: (input: RuleInput) => void;
}) {
  const [enabled, setEnabled] = useState(rule.enabled);
  const [types, setTypes] = useState<string[]>(rule.allowedCommitTypes);
  const [newType, setNewType] = useState("");
  const [typeError, setTypeError] = useState<string | null>(null);
  const [scopeRequired, setScopeRequired] = useState(rule.scopeRequired);
  const [pattern, setPattern] = useState(rule.taskKeyPattern);
  const defaultPattern = rule.defaultTaskKeyPattern ?? rule.taskKeyPattern;
  const example = rule.taskKeyExample ?? "FA-123";
  const conventional = rule.type === "CONVENTIONAL_COMMIT";
  const Icon = conventional ? GitCommitHorizontal : Tags;
  const locked = !rule.canManage || saving;
  const dirty = enabled !== rule.enabled || scopeRequired !== rule.scopeRequired
    || pattern !== rule.taskKeyPattern || types.join(",") !== rule.allowedCommitTypes.join(",");
  const invalid = conventional && enabled && types.length === 0;

  const addType = () => {
    const type = newType.trim().toLowerCase();
    if (!TYPE_PATTERN.test(type)) { setTypeError("Start with a letter; use letters, digits and hyphens (up to 32 characters)."); return; }
    if (types.includes(type)) { setTypeError("This type is already in the list."); return; }
    if (types.length >= 20) { setTypeError("A rule allows up to 20 commit types."); return; }
    if ([...types, type].join(",").length > 160) { setTypeError("The list is too long (160 characters in total)."); return; }
    setTypes(current => [...current, type]); setNewType(""); setTypeError(null);
  };
  const discard = () => {
    setEnabled(rule.enabled); setTypes(rule.allowedCommitTypes); setScopeRequired(rule.scopeRequired);
    setPattern(rule.taskKeyPattern); setNewType(""); setTypeError(null);
  };

  return <section aria-label={`${RULE_LABEL[rule.type as GitDevelopmentRuleType]} rule`} className="flex min-w-0 flex-col rounded-xl border">
    <header className="flex items-start justify-between gap-3 border-b px-4 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><Icon className="size-4" /></span>
        <div className="min-w-0">
          <h4 className="text-sm font-semibold">{conventional ? "Conventional commit" : "Task ID in commits"}</h4>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {rule.version ? `Version ${rule.version}` : "Not saved yet"}
            {dirty && <span className="ml-2 font-medium text-amber-700 dark:text-amber-300">Unsaved changes</span>}
          </p>
          {passRate && <button type="button" onClick={onViewResults}
            className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
            <span className="font-semibold tabular-nums text-foreground">{Math.round(passRate.passed / passRate.evaluated * 100)}%</span>
            passed ({passRate.passed} of {passRate.evaluated}) · View results<ArrowRight className="size-3" />
          </button>}
        </div>
      </div>
      <label className="flex shrink-0 items-center gap-2 text-xs font-medium">
        <Switch checked={enabled} disabled={locked} onCheckedChange={setEnabled}
          aria-label={conventional ? "Check conventional commits" : "Check task IDs"} />
        {enabled ? "On" : "Off"}
      </label>
    </header>

    <div className="flex-1 space-y-4 p-4">
      <div className="rounded-lg border bg-muted/30 px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Example</p>
        <code className="mt-1 block break-words text-sm">{conventional ? "feat(auth): add sign-in" : `feat(auth): add sign-in ${example}`}</code>
        <p className="mt-1 text-xs text-muted-foreground">{conventional
          ? "A commit message starts with an allowed type, an optional scope in parentheses, a colon and a summary."
          : <>Replace <span className="font-mono font-semibold text-foreground">{example}</span> with the ID shown on the task in the backlog or board.</>}</p>
      </div>

      {conventional ? <>
        <div className="space-y-2">
          <p className="text-xs font-medium">Allowed commit types</p>
          <div className="flex flex-wrap gap-1.5">{types.map(type => <Badge key={type} variant="outline" className="gap-1.5 py-1 font-mono">
            {type}<button type="button" aria-label={`Remove commit type ${type}`} disabled={locked}
              onClick={() => { setTypes(current => current.filter(item => item !== type)); setTypeError(null); }}
              className="rounded-full p-0.5 hover:bg-muted disabled:opacity-50"><X className="size-3" /></button>
          </Badge>)}</div>
          {!locked && <div className="flex gap-2">
            <Input aria-label="New commit type" placeholder="e.g. build, ci, perf" value={newType}
              onChange={event => { setNewType(event.target.value); setTypeError(null); }}
              onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); addType(); } }} className="h-8 text-xs" />
            <Button type="button" variant="outline" size="sm" disabled={!newType.trim()} onClick={addType}><Plus />Add type</Button>
          </div>}
          {typeError && <p role="alert" className="text-xs text-destructive">{typeError}</p>}
          {invalid && <p className="text-xs text-amber-700 dark:text-amber-300">Add at least one commit type to turn this rule on.</p>}
        </div>
        <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
          <Checkbox checked={scopeRequired} disabled={locked} onCheckedChange={value => setScopeRequired(value === true)} className="mt-0.5" />
          <span><span className="font-medium">Require a scope</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">As in <code>feat(auth): …</code>. When off, <code>feat: add sign-in</code> also passes.</span></span>
        </label>
      </> : <>
        <p className="text-xs text-muted-foreground">When on, each commit is searched for task IDs and every ID must point to an active task of the same master project. A result says whether the ID is valid, missing, unknown or from another project.</p>
        <details className="group rounded-lg border" open={rule.taskKeyPattern !== defaultPattern || undefined}>
          <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-xs font-medium">
            Task ID format <span className="font-normal text-muted-foreground">· Advanced</span>
            <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="grid gap-3 border-t p-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <label htmlFor={`task-pattern-${rule.type}`} className="text-xs font-medium">Regular expression</label>
              <Input id={`task-pattern-${rule.type}`} value={pattern} disabled={locked} onChange={event => setPattern(event.target.value)}
                aria-describedby={`task-pattern-help-${rule.type}`} className="h-8 font-mono text-xs" />
              <p className="text-xs text-muted-foreground">Keep the default to use this workspace's task IDs.</p>
              <Button type="button" variant="outline" size="sm" disabled={locked || pattern === defaultPattern} onClick={() => setPattern(defaultPattern)}>
                <RotateCcw />Use the default format
              </Button>
            </div>
            <aside id={`task-pattern-help-${rule.type}`} aria-label="Task ID format help" className="min-w-0 space-y-2 rounded-lg bg-muted/30 p-3 text-xs">
              <p>In <code className="font-semibold">{example}</code>, the part before <strong>-</strong> is the workspace prefix and the part after it is the task number.</p>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1">
                <dt className="font-mono">(?i)</dt><dd>Ignore upper and lower case.</dd>
                <dt className="font-mono">\Q…\E</dt><dd>Match the text in between literally, e.g. the workspace prefix.</dd>
                <dt className="font-mono">\d+</dt><dd>One or more digits, e.g. 1, 42, 123.</dd>
                <dt className="font-mono">\b</dt><dd>A whole ID only, never part of another word.</dd>
              </dl>
              <p className="border-t pt-2 text-muted-foreground">This format never creates tasks: a matched ID must still point to an existing task.</p>
            </aside>
          </div>
        </details>
      </>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>

    {dirty && rule.canManage && <footer className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-4 py-2.5">
      <span className="text-xs text-muted-foreground">Saved rules apply to the next validation.</span>
      <div className="flex gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={discard}>Discard</Button>
        <Button type="button" size="sm" disabled={saving || invalid}
          onClick={() => onSave({ type: rule.type as GitDevelopmentRuleType, enabled, allowedCommitTypes: types, scopeRequired, taskKeyPattern: pattern })}>
          {saving ? <LoaderCircle className="animate-spin" /> : <Save />}Save rule
        </Button>
      </div>
    </footer>}
  </section>;
}
