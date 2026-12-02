import { useState, type ReactNode } from "react";
import { BriefErrorBoundary } from "./BriefErrorBoundary";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight, CheckCircle2, ChevronDown, Clock, ClipboardList, Flag, Layers, ListChecks, LoaderCircle, Lock, Users,
} from "lucide-react";
import { projectAssignmentApi } from "@/api/features/project-assignment.api";
import { usePermissions } from "@/hooks/usePermissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  AssignmentBrief, AssignmentBriefMilestone, AssignmentBriefNode, AssignmentBriefRubric, AssignmentTemplate,
} from "@/types/features/project-assignment";
import { levelStyle, moduleAccent, ratingStyles, statStyles } from "./catalog-styles";
import { assignmentFailure, formatPublishedAt, isVersionChanged, milestoneDue } from "./master-catalog.utils";
import { LevelPill } from "./CatalogBits";
import { BriefRolePolicy } from "./BriefRolePolicy";

type BriefTab = "overview" | "milestones" | "rubrics";

/** A milestone located in the master/module tree; `key` is stable within one brief. */
interface MilestoneEntry { key: string; node: AssignmentBriefNode; index: number; milestone: AssignmentBriefMilestone }

function flatten(node: AssignmentBriefNode): AssignmentBriefNode[] {
  return [node, ...node.modules.flatMap(flatten)];
}

function entriesOf(nodes: AssignmentBriefNode[]): MilestoneEntry[] {
  return nodes.flatMap(node => node.milestones.map((milestone, index) => ({
    key: `${node.templateId}:${index}`, node, index, milestone,
  })));
}

function score(value: number | null | undefined) {
  if (value == null) return null;
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

export function MasterBriefDialog({ classId, sessionId, template, selectedId, onClose, onSelect, onVersionChanged }: {
  classId: number;
  sessionId: number;
  /** The popup is open while a template is given. */
  template: AssignmentTemplate | null;
  selectedId: number | null;
  onClose: () => void;
  /** Omitted when the selection can no longer change (e.g. after the project step). */
  onSelect?: (template: AssignmentTemplate) => void;
  onVersionChanged: () => void;
}) {
  const { user, activeRole } = usePermissions();
  const brief = useQuery({
    queryKey: ["master-assignment-brief", classId, sessionId, user.email, activeRole, template?.id, template?.versionId],
    queryFn: ({ signal }) => projectAssignmentApi.brief(classId, sessionId, template!, signal),
    enabled: template !== null,
    retry: false,
    // Cached content shows instantly on reopen, then refreshes: linked data such as rubrics can change server side.
    staleTime: 0,
  });
  const data = brief.data;
  const selected = template !== null && template.id === selectedId;
  const level = data?.master.level ?? (template && "level" in template ? template.level as string | null : null);
  const published = formatPublishedAt(data?.publishedAt);

  return <Dialog open={template !== null} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="flex max-h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl [&>[data-slot=dialog-close]]:z-30">
      <header className={"sticky top-0 z-20 shrink-0 border-b bg-linear-to-br to-background px-4 pt-4 pb-3 sm:px-6 " + levelStyle(level).tint}>
        <div className="flex flex-wrap items-center gap-1.5 pr-8 text-xs text-muted-foreground">
          {template?.code && <span className="font-mono font-medium">{template.code}</span>}
          {template && <Badge variant="outline" className="bg-background/70 font-normal">{template.version}</Badge>}
          <LevelPill level={level} />
          {data?.category && <span className="rounded-full border bg-background/70 px-2 py-0.5">{data.category}</span>}
          {published && <span>· Công bố {published}</span>}
        </div>
        <DialogTitle className="mt-2 text-xl leading-snug font-semibold">{data?.master.name ?? template?.name}</DialogTitle>
        <DialogDescription className={data?.master.technologyStack ? "mt-1" : "sr-only"}>
          {data?.master.technologyStack ?? "Thông tin đề bài Master"}
        </DialogDescription>
        {data && <>
          <p className="mt-2 text-xs font-medium text-sky-800 dark:text-sky-200">Giao toàn Master · {data.master.rolePolicy.allowMultiRole
            ? "Cho phép một người giữ nhiều vai trò" : "Mỗi người chỉ được giữ một vai trò"}</p>
          <HeaderStats brief={data} />
        </>}
      </header>

      {brief.isPending ? <div role="status" aria-label="Đang tải đề bài" className="grid gap-3 p-6">
        <Skeleton className="h-9 w-72" /><Skeleton className="h-24" /><Skeleton className="h-40" />
      </div> : brief.isError ? <div className="p-6">
        <div role="alert" className="grid gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {isVersionChanged(brief.error) ? <>
            <p>Đề bài vừa có phiên bản mới. Tải lại thư viện để xem phiên bản đang công bố.</p>
            <Button className="w-fit" variant="outline" size="sm" onClick={onVersionChanged}>Tải lại thư viện</Button>
          </> : <>
            <p>{assignmentFailure(brief.error, "Không tải được đề bài.")}</p>
            <Button className="w-fit" variant="outline" size="sm" onClick={() => void brief.refetch()}>Thử lại</Button>
          </>}
        </div>
      </div> : data && <BriefErrorBoundary key={data.versionId} onRetry={() => void brief.refetch()}>
        <BriefBody brief={data} />
      </BriefErrorBoundary>}

      <footer className="sticky bottom-0 z-20 flex shrink-0 flex-col-reverse gap-2 border-t bg-background px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="size-3.5" aria-hidden="true" /> Nội dung theo phiên bản {template?.version}, cố định khi gán cho Team.
        </p>
        <div className="flex gap-2 sm:justify-end">
          <Button variant="outline" onClick={onClose}>Đóng</Button>
          {onSelect && template && (selected
            ? <Button disabled className="bg-teal-600 text-white disabled:opacity-100 dark:bg-teal-500 dark:text-slate-950">
              <CheckCircle2 className="size-4" /> Đang chọn đề này</Button>
            : <Button className="bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-400" disabled={!data} onClick={() => onSelect(template)}>
              {brief.isFetching && <LoaderCircle className="size-4 animate-spin" />} Chọn đề bài này <ArrowRight className="size-4" />
            </Button>)}
        </div>
      </footer>
    </DialogContent>
  </Dialog>;
}

function HeaderStats({ brief }: { brief: AssignmentBrief }) {
  const master = brief.master;
  const nodes = flatten(master);
  const stats = [
    { key: "modules", icon: Layers, label: "Tổng module", value: String(nodes.length - 1) },
    { key: "milestones", icon: Flag, label: "Milestone toàn đề", value: String(entriesOf(nodes).length) },
    { key: "members", icon: Users, label: "Team nhận toàn Master", value: `${master.minMembers}–${master.maxMembers} người` },
    { key: "duration", icon: Clock, label: "Thời lượng", value: master.estimatedDurationWeeks ? `${master.estimatedDurationWeeks} tuần` : "—" },
  ] as const;
  return <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
    {stats.map(({ key, icon: Icon, label, value }) => <div key={key} className="flex items-center gap-2.5 rounded-lg border bg-background/80 p-2.5">
      <span className={"grid size-8 shrink-0 place-items-center rounded-md " + statStyles[key].chip}><Icon className="size-4" aria-hidden="true" /></span>
      <div className="min-w-0"><dt className="text-[11px] text-muted-foreground">{label}</dt><dd className="truncate text-sm font-semibold">{value}</dd></div>
    </div>)}
  </dl>;
}

function BriefBody({ brief }: { brief: AssignmentBrief }) {
  const nodes = flatten(brief.master);
  const entries = entriesOf(nodes);
  const rubricEntries = entries.filter(entry => entry.milestone.rubric != null);
  const [tab, setTab] = useState<BriefTab>("overview");
  const [rubricKey, setRubricKey] = useState<string | null>(null);
  const activeRubric = rubricEntries.find(entry => entry.key === rubricKey) ?? rubricEntries[0];

  function openRubric(key: string) {
    setRubricKey(key);
    setTab("rubrics");
  }

  return <Tabs value={tab} onValueChange={value => setTab(value as BriefTab)} className="min-h-0 flex-1 gap-0 overflow-hidden">
    <div className="shrink-0 border-b bg-muted/15 px-4 sm:px-6">
      <TabsList variant="line" className="h-12 w-full justify-start gap-1.5 overflow-x-auto sm:gap-5">
        <TabsTrigger value="overview" className="flex-none px-0.5 text-xs sm:text-sm data-[state=active]:text-indigo-700 data-[state=active]:after:bg-indigo-500 dark:data-[state=active]:text-indigo-300">
          <Layers className="size-3.5 sm:size-4" aria-hidden="true" />Tổng quan</TabsTrigger>
        <TabsTrigger value="milestones" className="flex-none px-0.5 text-xs sm:text-sm data-[state=active]:text-sky-700 data-[state=active]:after:bg-sky-500 dark:data-[state=active]:text-sky-300">
          <Flag className="size-3.5 sm:size-4" aria-hidden="true" />Milestone <Count value={entries.length} /></TabsTrigger>
        <TabsTrigger value="rubrics" className="flex-none px-0.5 text-xs sm:text-sm data-[state=active]:text-violet-700 data-[state=active]:after:bg-violet-500 dark:data-[state=active]:text-violet-300">
          <ClipboardList className="size-3.5 sm:size-4" aria-hidden="true" />Rubric <Count value={rubricEntries.length} /></TabsTrigger>
      </TabsList>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
      <TabsContent value="overview"><Overview brief={brief} nodes={nodes} /></TabsContent>
      <TabsContent value="milestones"><Milestones nodes={nodes} master={brief.master} onOpenRubric={openRubric} /></TabsContent>
      <TabsContent value="rubrics">
        {activeRubric ? <Rubrics entries={rubricEntries} active={activeRubric} master={brief.master} onChange={setRubricKey} />
          : <Empty icon={<ClipboardList className="size-6" />}>Các milestone của đề bài chưa gắn rubric chấm điểm.</Empty>}
      </TabsContent>
    </div>
  </Tabs>;
}

function Count({ value }: { value: number }) {
  return <span className="ml-1 rounded-full bg-muted px-1.5 py-px text-[11px] font-medium text-muted-foreground tabular-nums">{value}</span>;
}

function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return <div className="mb-2.5 flex items-center justify-between gap-2">
    <h3 className="text-sm font-semibold">{children}</h3>{aside}
  </div>;
}

function Empty({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return <div className="grid justify-items-center gap-3 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
    <span className="grid size-12 place-items-center rounded-full bg-muted">{icon}</span>{children}
  </div>;
}

function nodeLabel(node: AssignmentBriefNode, master: AssignmentBriefNode) {
  return node === master ? "Cấp Master" : `Module · ${node.name}`;
}

/* ---------- Overview ---------- */

function Overview({ brief, nodes }: { brief: AssignmentBrief; nodes: AssignmentBriefNode[] }) {
  const master = brief.master;
  const backlog = nodes.filter(node => node.backlogItems.length > 0);
  const backlogCount = backlog.reduce((sum, node) => sum + node.backlogItems.length, 0);
  return <div className="grid gap-6">
    <div className="grid items-start gap-4 lg:grid-cols-2">
    <section className="rounded-xl border border-sky-100 bg-sky-50/30 p-4 dark:border-sky-900/60 dark:bg-sky-950/15">
      <SectionTitle><span className="text-sky-800 dark:text-sky-200">Mô tả đề bài theo phiên bản công bố</span></SectionTitle>
      {master.description
        ? <p className="max-w-prose whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90">{master.description}</p>
        : <p className="text-sm text-muted-foreground">Đề bài chưa có mô tả.</p>}
    </section>
    <section className="rounded-xl border border-indigo-100 bg-indigo-50/30 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/15">
      <SectionTitle><span className="text-indigo-800 dark:text-indigo-200">Vai trò khi giao toàn Master</span></SectionTitle>
      <BriefRolePolicy node={master} />
    </section>
    </div>
    {master.modules.length > 0 && <section>
      <SectionTitle aside={<span className="text-xs text-muted-foreground">{master.modules.length} module trực tiếp</span>}>
        <span className="inline-flex items-center gap-2 text-indigo-800 dark:text-indigo-200"><Layers className="size-4" aria-hidden="true" />Module và quy định khi chia cho các Team</span></SectionTitle>
      <p className="mb-3 text-xs leading-relaxed text-muted-foreground">Mỗi module có sĩ số và quy định vai trò riêng.
        Nếu một Team nhận nhiều module, Team phải đáp ứng đồng thời quy định của các module được giao.</p>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{master.modules.map(module => <ModuleCard key={module.templateId} module={module} />)}</div>
    </section>}
    {backlogCount > 0 && <details className="group rounded-xl border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold">
        <span className="flex items-center gap-2"><ListChecks className="size-4 text-teal-600 dark:text-teal-300" /> Backlog gợi ý <Count value={backlogCount} /></span>
        <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid gap-4 border-t px-4 py-3">
        <p className="text-xs text-muted-foreground">Các hạng mục này được tạo sẵn trong Product Backlog của Team khi phân công được công bố.</p>
        {backlog.map(node => <div key={node.templateId} className="grid gap-2">
          {backlog.length > 1 && <p className="text-xs font-medium text-muted-foreground">{nodeLabel(node, master)}</p>}
          <ul className="grid gap-1.5">
            {node.backlogItems.map((item, index) => <li key={index} className="flex items-start justify-between gap-3 rounded-lg bg-muted/30 px-3 py-2 text-sm">
              <div className="min-w-0"><p className="break-words font-medium">{item.title}</p>
                {item.description && <p className="break-words text-xs text-muted-foreground">{item.description}</p>}</div>
              {item.suggestedRole && <Badge variant="outline" className="shrink-0">{item.suggestedRole}</Badge>}
            </li>)}
          </ul>
        </div>)}
      </div>
    </details>}
  </div>;
}

function ModuleCard({ module }: { module: AssignmentBriefNode }) {
  return <article className={"grid content-start gap-3 rounded-xl border border-l-4 bg-card p-4 " + moduleAccent}>
    <div className="flex flex-wrap items-center gap-2">
      <h4 className="break-words font-semibold text-indigo-800 dark:text-indigo-200">{module.name}</h4>
      {module.code && <span className="font-mono text-xs text-muted-foreground">{module.code}</span>}
    </div>
    {module.description && <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{module.description}</p>}
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1"><Users className={"size-3.5 " + statStyles.members.icon} />{module.minMembers}–{module.maxMembers} người</span>
      <span className="inline-flex items-center gap-1"><Flag className={"size-3.5 " + statStyles.milestones.icon} />{module.milestones.length} milestone</span>
      {module.modules.length > 0 && <span className="inline-flex items-center gap-1"><Layers className="size-3.5" />{module.modules.length} module con</span>}
    </p>
    <div className="border-t pt-3"><BriefRolePolicy node={module} compact /></div>
  </article>;
}

/* ---------- Milestones ---------- */

function Milestones({ nodes, master, onOpenRubric }: {
  nodes: AssignmentBriefNode[]; master: AssignmentBriefNode; onOpenRubric: (key: string) => void;
}) {
  const groups = nodes.filter(node => node.milestones.length > 0);
  if (groups.length === 0) return <Empty icon={<Flag className="size-6" />}>Đề bài chưa có milestone.</Empty>;
  return <div className="grid gap-6">
    <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50/70 p-4 dark:border-sky-900 dark:bg-sky-950/30">
      <span className={"grid size-9 shrink-0 place-items-center rounded-lg " + statStyles.milestones.chip}><Flag className="size-5" aria-hidden="true" /></span>
      <div className="space-y-1"><h3 className="text-sm font-semibold text-sky-900 dark:text-sky-200">Lộ trình và yêu cầu bàn giao</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">Milestone được nhóm theo Master và từng module. Chọn “Xem rubric” để xem đúng tiêu chí chấm điểm của milestone.</p></div>
    </div>
    {groups.map(node => <section key={node.templateId} aria-label={`Milestone của ${node.name}`}>
      <SectionTitle aside={<Badge variant="outline" className="shrink-0 font-normal">{node.milestones.length} milestone</Badge>}>
        <span className="text-sky-800 dark:text-sky-200">{nodeLabel(node, master)}</span></SectionTitle>
      <ol className="relative grid gap-4 before:absolute before:top-3 before:bottom-3 before:left-[0.9rem] before:w-px before:bg-sky-200 dark:before:bg-sky-900">
        {node.milestones.map((milestone, index) => <MilestoneItem key={index} index={index} milestone={milestone}
          onOpenRubric={milestone.rubric ? () => onOpenRubric(`${node.templateId}:${index}`) : undefined} />)}
      </ol>
    </section>)}
  </div>;
}

function MilestoneItem({ index, milestone, onOpenRubric }: {
  index: number; milestone: AssignmentBriefMilestone; onOpenRubric?: () => void;
}) {
  const due = milestoneDue(milestone);
  const rubric = milestone.rubric;
  return <li className="relative grid grid-cols-[1.8rem_minmax(0,1fr)] gap-3">
    <span className="z-10 grid size-7 place-items-center rounded-full border-2 border-background bg-sky-100 text-xs font-semibold text-sky-700 ring-1 ring-sky-200 dark:bg-sky-950 dark:text-sky-300 dark:ring-sky-900">
      {index + 1}</span>
    <div className="grid min-w-0 gap-3 rounded-xl border border-sky-100 bg-card p-4 dark:border-sky-900/60">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="break-words font-semibold text-sky-900 dark:text-sky-200">{milestone.title}</h4>
        <span className={"rounded-full px-2 py-0.5 text-[11px] font-medium " + (milestone.mandatory
          ? "border border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-200"
          : "border bg-muted/40 text-muted-foreground")}>{milestone.mandatory ? "Bắt buộc" : "Tùy chọn"}</span>
      </div>
      {(due || milestone.weight != null) && <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {due && <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"><Clock className="size-3.5" aria-hidden="true" />{due}</span>}
        {milestone.weight != null && <span className="inline-flex items-center gap-2">
          Trọng số <span className="font-medium text-foreground tabular-nums">{score(milestone.weight)}%</span>
          <span aria-hidden="true" className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-sky-500" style={{ width: `${Math.min(100, Math.max(0, milestone.weight))}%` }} />
          </span>
        </span>}
      </div>}
      {milestone.description && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{milestone.description}</p>}
      {milestone.checklist.length > 0 && <div className="grid gap-2 rounded-lg bg-muted/30 p-3">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><ListChecks className="size-3.5 text-teal-600 dark:text-teal-300" aria-hidden="true" />Yêu cầu bàn giao</p>
        <ul className="grid gap-1.5 text-sm">
        {milestone.checklist.map((item, itemIndex) => <li key={itemIndex} className="flex items-start gap-2">
          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
          <span className="break-words">{item.content}{item.mandatory && <span className="text-destructive" title="Bắt buộc"> *</span>}</span>
        </li>)}
      </ul></div>}
      {rubric && onOpenRubric && <button type="button" onClick={onOpenRubric}
        className="group/rubric flex w-full items-center justify-between gap-2 rounded-lg border border-violet-200 bg-violet-50/50 px-3 py-2.5 text-left text-xs transition-colors hover:bg-violet-100/70 dark:border-violet-900 dark:bg-violet-950/20 dark:hover:bg-violet-950/50">
        <span className="flex min-w-0 items-center gap-2">
          <ClipboardList className="size-4 shrink-0 text-violet-600 dark:text-violet-300" aria-hidden="true" />
          <span className="break-words"><span className="font-medium text-violet-800 dark:text-violet-200">Rubric:</span> {rubricTitle(rubric)}
            <span className="text-muted-foreground"> · {rubric.criteria.length} tiêu chí{rubric.totalMaxScore != null && ` · ${score(rubric.totalMaxScore)} điểm`}</span></span>
        </span>
        <span className="flex shrink-0 items-center gap-1 font-medium text-violet-700 dark:text-violet-300">Xem rubric <ArrowRight className="size-3.5 transition-transform group-hover/rubric:translate-x-0.5" /></span>
      </button>}
    </div>
  </li>;
}

function rubricTitle(rubric: AssignmentBriefRubric) {
  return rubric.name ?? "Tiêu chí chấm điểm";
}

/* ---------- Rubrics ---------- */

function Rubrics({ entries, active, master, onChange }: {
  entries: MilestoneEntry[]; active: MilestoneEntry; master: AssignmentBriefNode; onChange: (key: string) => void;
}) {
  const rubric = active.milestone.rubric;
  if (!rubric) return null;
  return <div className="grid items-start gap-4 md:grid-cols-[13rem_minmax(0,1fr)]">
    <nav aria-label="Milestone có rubric" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0">
      {entries.map(entry => {
        const current = entry.key === active.key;
        return <button key={entry.key} type="button" aria-current={current ? "true" : undefined} onClick={() => onChange(entry.key)}
          className={"grid min-w-44 gap-1 rounded-lg border px-3 py-3 text-left text-sm transition-colors md:min-w-0 "
            + (current ? "border-violet-300 bg-violet-50 ring-1 ring-violet-200 dark:border-violet-700 dark:bg-violet-950/40 dark:ring-violet-900" : "bg-card hover:border-violet-200 hover:bg-violet-50/30 dark:hover:border-violet-800 dark:hover:bg-violet-950/20")}>
          <span className="text-[11px] text-muted-foreground">{entry.node === master ? `Milestone ${entry.index + 1}` : entry.node.name}</span>
          <span className={"break-words font-medium " + (current ? "text-violet-800 dark:text-violet-200" : "")}>{entry.milestone.title}</span>
          <span className="text-[11px] text-muted-foreground">{entry.milestone.rubric?.criteria.length} tiêu chí</span>
        </button>;
      })}
    </nav>
    <section aria-label={`Rubric của ${active.milestone.title}`} className="grid min-w-0 content-start gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-violet-200 bg-linear-to-br from-violet-50 to-background p-4 dark:border-violet-900 dark:from-violet-950/40">
        <div className="min-w-0 space-y-1">
          <p className="text-xs text-muted-foreground">{nodeLabel(active.node, master)} · {active.milestone.title}</p>
          <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-violet-900 dark:text-violet-200">
            <ClipboardList className="size-4 shrink-0 text-violet-500" aria-hidden="true" />
            {rubricTitle(rubric)}{rubric.version && <Badge variant="outline" className="bg-background/70 font-normal">{rubric.version}</Badge>}
          </h3>
          {rubric.description && <p className="text-sm text-muted-foreground">{rubric.description}</p>}
          {rubric.legacy && <p className="text-xs text-muted-foreground">Tiêu chí được nhập trực tiếp trong đề bài (chưa dùng thư viện rubric).</p>}
        </div>
        <div className="grid shrink-0 justify-items-end gap-0.5 rounded-lg border border-violet-100 bg-background/90 px-3 py-2 text-right dark:border-violet-900">
          <span className="text-[11px] text-muted-foreground">Tổng điểm tối đa</span>
          <span className="text-lg font-semibold text-violet-700 tabular-nums dark:text-violet-300">{score(rubric.totalMaxScore) ?? "—"}</span>
        </div>
      </div>
      <ol className="grid gap-3">
        {rubric.criteria.map((criterion, index) => <li key={criterion.code ?? index} className="grid gap-3 rounded-xl border border-violet-100 bg-card p-4 dark:border-violet-900/60">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 rounded-md bg-violet-50 px-2 py-1 font-mono text-[11px] font-medium text-violet-700 dark:bg-violet-950/50 dark:text-violet-300">{criterion.code ?? String(index + 1).padStart(2, "0")}</span>
              <h4 className="break-words font-semibold">{criterion.name}</h4>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {criterion.weight != null && <span>Trọng số <span className="font-semibold text-foreground tabular-nums">{score(criterion.weight)}%</span></span>}
              {criterion.maxScore != null && <span className="rounded-full bg-violet-50 px-2 py-0.5 font-medium text-violet-700 tabular-nums dark:bg-violet-950/40 dark:text-violet-300">
                {score(criterion.maxScore)} điểm</span>}
            </div>
          </div>
          {criterion.weight != null && <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
            <span className="block h-full rounded-full bg-violet-500/80" style={{ width: `${Math.min(100, Math.max(0, criterion.weight))}%` }} />
          </span>}
          {criterion.description && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{criterion.description}</p>}
          {criterion.ratings.length > 0 && <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {criterion.ratings.map(rating => {
              const style = ratingStyles[rating.level] ?? ratingStyles.FAIR;
              return <li key={rating.level} className={"grid content-start gap-1 rounded-lg border p-2.5 " + style.tile}>
                <span className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span className="flex items-center gap-1.5"><span aria-hidden="true" className={"size-2 rounded-full " + style.dot} />{style.label}</span>
                  <span className="font-medium text-muted-foreground tabular-nums">{score(rating.percentage)}%</span>
                </span>
                <span className="break-words text-xs text-foreground/80">{rating.description}</span>
              </li>;
            })}
          </ul>}
        </li>)}
      </ol>
      {rubric.criteria.length === 0 && <Empty icon={<ClipboardList className="size-6" />}>Rubric này chưa có tiêu chí chấm điểm.</Empty>}
    </section>
  </div>;
}
