import type { ComponentType, ReactNode } from "react";
import { RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * WS-GH-03: the frame of the development-insight views (Unmapped, Rules, Compliance, Reports), matching the
 * repository views of the GitHub tab: a title named like the tab with one line of description, a summary
 * chip and the primary actions on the right, then a filter toolbar and the content. No accent colours —
 * colour is kept for state.
 */
export function InsightPanel({ icon: Icon, title, description, summary, actions, toolbar, children, id }: {
  icon: ComponentType<{ className?: string }>;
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
      <div className="min-w-0 space-y-0.5">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4 text-muted-foreground" />{title}</h3>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {(summary || actions) && <div className="flex flex-wrap items-center gap-2">{summary}{actions}</div>}
    </header>
    {toolbar && <div role="group" aria-label={`${title} filters`} className="flex flex-wrap items-center gap-2 border-b px-4 py-2 sm:px-5">{toolbar}</div>}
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

/** Headline numbers of a view; a figure with `onClick` opens the matching list. */
export function KpiStrip({ items }: {
  items: Array<{ label: string; value: ReactNode; hint?: string; tone?: "default" | "warning"; onClick?: () => void }>;
}) {
  return <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
    {items.map(item => {
      const body = <>
        <span className="block text-[11px] text-muted-foreground">{item.label}</span>
        <span className={cn("mt-0.5 block text-lg font-semibold tabular-nums",
          item.tone === "warning" && "text-amber-700 dark:text-amber-300")}>{item.value}</span>
      </>;
      return item.onClick
        ? <button key={item.label} type="button" onClick={item.onClick} title={item.hint}
          className="min-w-0 rounded-lg border px-3 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</button>
        : <div key={item.label} title={item.hint} className="min-w-0 rounded-lg border px-3 py-2">{body}</div>;
    })}
  </div>;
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
