import type { ComponentType, ReactNode } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { INSIGHT_TONES, type InsightTone } from "./insight-tones";

/** Small coloured square holding an icon (panel titles, figures, rule cards). */
export function ToneIcon({ icon: Icon, tone, size = "md", className }: {
  icon: ComponentType<{ className?: string }>; tone: InsightTone; size?: "sm" | "md"; className?: string;
}) {
  return <span aria-hidden="true" className={cn("grid shrink-0 place-items-center rounded-lg", INSIGHT_TONES[tone].chip,
    size === "sm" ? "size-7" : "size-8", className)}>
    <Icon className={size === "sm" ? "size-3.5" : "size-4"} />
  </span>;
}

/** Thin ratio bar; `segments` are drawn left to right on a neutral track. */
export function RatioBar({ segments, label, className }: {
  segments: Array<{ value: number; tone: InsightTone; label: string }>; label: string; className?: string;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  return <div role="img" aria-label={`${label}: ${segments.map(segment => `${segment.value} ${segment.label}`).join(", ")}`}
    className={cn("flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800", className)}>
    {total > 0 && segments.filter(segment => segment.value > 0).map(segment => <span key={segment.label} title={`${segment.value} ${segment.label}`}
      className={cn("h-full", INSIGHT_TONES[segment.tone].bar)} style={{ width: `${segment.value / total * 100}%` }} />)}
  </div>;
}

/**
 * WS-GH-03: the frame of the development-insight views (Unmapped, Rules, Compliance, Reports), matching the
 * repository views of the GitHub tab: a title named like the tab with one line of description, a summary
 * chip and the primary actions on the right, then a filter toolbar and the content. The title icon carries
 * the view's hue; the card itself stays neutral.
 */
export function InsightPanel({ icon, tone = "slate", title, description, summary, actions, toolbar, children, id }: {
  icon: ComponentType<{ className?: string }>;
  tone?: InsightTone;
  title: string;
  description: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return <section id={id} aria-label={title} className="min-w-0 overflow-hidden rounded-xl border border-slate-200/80 bg-card dark:border-border">
    <header className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3 sm:px-5">
      <div className="flex min-w-0 items-start gap-3">
        <ToneIcon icon={icon} tone={tone} />
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
      </div>
      {(summary || actions) && <div className="flex flex-wrap items-center gap-2">{summary}{actions}</div>}
    </header>
    {toolbar && <div role="group" aria-label={`${title} filters`} className="flex flex-wrap items-center gap-2 border-b bg-slate-50/50 px-4 py-2 dark:bg-muted/10 sm:px-5">{toolbar}</div>}
    <div className="space-y-4 p-4 sm:p-5">{children}</div>
  </section>;
}

/** A count next to the title ("42 activities"). */
export function SummaryChip({ children }: { children: ReactNode }) {
  return <span className="rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">{children}</span>;
}

/** Search box of a toolbar. */
export function ToolbarSearch({ value, onChange, placeholder, label }: {
  value: string; onChange: (value: string) => void; placeholder: string; label: string;
}) {
  return <div className="relative min-w-52 flex-1">
    <Search className="absolute left-2.5 top-2 size-4 text-muted-foreground" aria-hidden="true" />
    <Input aria-label={label} placeholder={placeholder} value={value} onChange={event => onChange(event.target.value)} className="h-8 pl-8 text-xs" />
  </div>;
}

export interface KpiItem {
  label: string;
  value: ReactNode;
  hint?: string;
  /** Hue of the icon chip (and of the ratio bar). */
  tone?: InsightTone;
  icon?: ComponentType<{ className?: string }>;
  /** The value itself takes the tone (a count that needs attention). */
  emphasis?: boolean;
  /** 0–1: a thin bar under the value (a rate). */
  progress?: number;
  onClick?: () => void;
}

/** Headline numbers of a view; a figure with `onClick` opens the matching list. */
export function KpiStrip({ items, className }: { items: KpiItem[]; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5", className)}>
    {items.map(item => <Kpi key={item.label} item={item} />)}
  </div>;
}

export function Kpi({ item }: { item: KpiItem }) {
  const tone = item.tone ?? "slate";
  const body = <>
    <span className="flex items-center justify-between gap-2">
      <span className="truncate text-[11px] text-muted-foreground">{item.label}</span>
      {item.icon && <ToneIcon icon={item.icon} tone={tone} size="sm" className="size-6 rounded-md" />}
    </span>
    <span className={cn("mt-0.5 block text-lg font-semibold tabular-nums", item.emphasis && INSIGHT_TONES[tone].text)}>{item.value}</span>
    {item.progress !== undefined && <span className={cn("mt-1.5 block h-1 overflow-hidden rounded-full", INSIGHT_TONES[tone].track)}>
      <span className={cn("block h-full rounded-full", INSIGHT_TONES[tone].bar)} style={{ width: `${Math.max(0, Math.min(1, item.progress)) * 100}%` }} />
    </span>}
  </>;
  const frame = "min-w-0 rounded-lg border bg-card px-3 py-2";
  return item.onClick
    ? <button type="button" onClick={item.onClick} title={item.hint}
      className={cn(frame, "text-left transition-colors hover:border-slate-300 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:border-slate-600")}>{body}</button>
    : <div title={item.hint} className={frame}>{body}</div>;
}

/** Server-paged list footer, same look as the client-paged `GitListPagination`. */
export function InsightPager({ page, totalPages, totalElements, busy, onPage, label }: {
  page: number; totalPages: number; totalElements: number; busy?: boolean; onPage: (page: number) => void; label: string;
}) {
  if (totalPages <= 1) return null;
  return <nav aria-label={`${label} pagination`} className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
    <span>{totalElements} items · Page {page + 1} of {totalPages}</span>
    <div className="flex gap-2">
      <Button type="button" size="sm" variant="outline" disabled={busy || page === 0} onClick={() => onPage(page - 1)}>Previous</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy || page + 1 >= totalPages} onClick={() => onPage(page + 1)}>Next</Button>
    </div>
  </nav>;
}

/** Load failure of a view, with a retry. */
export function InsightError({ message, busy, onRetry }: { message: string; busy?: boolean; onRetry: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
    {message}
    <Button variant="ghost" size="sm" className="h-7" disabled={busy} onClick={onRetry}>
      <RefreshCw className={busy ? "animate-spin" : undefined} />Try again
    </Button>
  </div>;
}
