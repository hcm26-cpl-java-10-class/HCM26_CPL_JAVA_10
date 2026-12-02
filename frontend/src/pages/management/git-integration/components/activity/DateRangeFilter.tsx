import { Input } from "@/components/ui/input";

/**
 * WS-GH-03: one date range control for every view of the GitHub tab — a label, two calendar days (both
 * included) and an order that always holds: picking a start after the end moves the end, and vice versa.
 */
export function DateRangeFilter({ label, from, to, onChange }: {
  /** What the dates bound, e.g. "Committed", "Created", "Reviewed". */
  label: string;
  from?: string;
  to?: string;
  onChange: (range: { from?: string; to?: string }) => void;
}) {
  const setFrom = (value: string) => onChange({ from: value || undefined, to: value ? (to && to >= value ? to : value) : undefined });
  const setTo = (value: string) => onChange({ to: value || undefined, from: value ? (from && from <= value ? from : value) : undefined });
  return <span role="group" aria-label={`${label} dates`} className="flex items-center gap-1 text-xs text-muted-foreground">
    {label}
    <Input type="date" aria-label={`${label} from`} value={from ?? ""} max={to} onChange={event => setFrom(event.target.value)} className="h-8 w-36 text-xs" />
    <span aria-hidden="true">–</span>
    <Input type="date" aria-label={`${label} to`} value={to ?? ""} min={from} onChange={event => setTo(event.target.value)} className="h-8 w-36 text-xs" />
  </span>;
}
