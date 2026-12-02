import type { ReactNode } from "react";
import { Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { GitActivityTrendPoint, GitDeveloperActivityRow } from "@/api/features/workspace-git.api";
import { CHART_COLORS } from "@/pages/management/git-integration/components/git-integration.styles";
import { REPORT_COLORS, totalCommits } from "./developer-activity";


const AXIS_TICK = { fontSize: 11, fill: "var(--muted-foreground)" };

function Swatch({ color, round = false }: { color: string; round?: boolean }) {
  return <span className={round ? "size-2.5 shrink-0 rounded-full" : "size-2.5 shrink-0 rounded-[2px]"} style={{ background: color }} aria-hidden="true" />;
}

/** A chart with its title, legend (identity never by colour alone) and a hidden table of every value. */
function ChartCard({ title, legend, table, className, children }: {
  title: string;
  legend: Array<{ label: string; color: string; value?: number }>;
  table: { columns: string[]; rows: Array<Array<string | number>> };
  className?: string;
  children: ReactNode;
}) {
  return <section aria-label={title} className={`min-w-0 rounded-xl border ${className ?? ""}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {legend.map(item => <li key={item.label} className="flex items-center gap-1.5"><Swatch color={item.color} />{item.label}
          {item.value != null && <span className="font-semibold tabular-nums text-foreground">{item.value}</span>}</li>)}
      </ul>
    </div>
    <div className="px-2 py-3">{children}</div>
    <div className="sr-only"><table>
      <caption>{title}</caption>
      <thead><tr>{table.columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
      <tbody>{table.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody>
    </table></div>
  </section>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="flex h-40 items-center justify-center text-sm text-muted-foreground">{children}</p>;
}

function SimpleTooltip({ active, payload, label }: { active?: boolean; label?: string;
  payload?: ReadonlyArray<{ name?: string; value?: number; color?: string; payload?: { name?: string } }> }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-md border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-sm">
    {(label ?? payload[0]?.payload?.name) && <p className="font-medium">{label ?? payload[0]?.payload?.name}</p>}
    {payload.map(item => <p key={item.name} className="mt-0.5 flex items-center gap-1.5 text-muted-foreground">
      <Swatch color={item.color ?? "currentColor"} />{item.name}: <span className="font-semibold tabular-nums text-foreground">{item.value}</span>
    </p>)}
  </div>;
}

/** Commits per day, week or month of the report period, regular and merge commits as two series. */
export function CommitTrendChart({ trend, variant = "bar", className }: {
  trend: GitActivityTrendPoint[]; variant?: "bar" | "line"; className?: string;
}) {
  const empty = trend.every(point => point.commits + point.mergeCommits === 0);
  return <ChartCard title="Commit trend" className={className}
    legend={[{ label: "Commits", color: CHART_COLORS.bar }, { label: "Merge commits", color: CHART_COLORS.mergeCommit }]}
    table={{ columns: ["Period", "Commits", "Merge commits"], rows: trend.map(point => [point.label, point.commits, point.mergeCommits]) }}>
    {trend.length === 0 || empty ? <Empty>No commits in this period.</Empty> : <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={trend} margin={{ top: 4, right: 8, bottom: 0, left: -12 }} barCategoryGap="25%" accessibilityLayer>
          <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
          <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: CHART_COLORS.grid }} tick={AXIS_TICK} minTickGap={12} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} tick={AXIS_TICK} />
          <Tooltip content={<SimpleTooltip />} isAnimationActive={false}
            cursor={variant === "line" ? { stroke: "var(--muted-foreground)", strokeDasharray: "3 3" } : { fill: "var(--muted)", opacity: 0.6 }} />
          {variant === "line" ? <>
            <Area type="monotone" dataKey="commits" name="Commits" stroke={CHART_COLORS.bar} fill={CHART_COLORS.bar} fillOpacity={0.15}
              strokeWidth={2} dot={false} isAnimationActive={false} />
            <Area type="monotone" dataKey="mergeCommits" name="Merge commits" stroke={CHART_COLORS.mergeCommit} fill={CHART_COLORS.mergeCommit}
              fillOpacity={0.15} strokeWidth={2} dot={false} isAnimationActive={false} />
          </> : <>
            <Bar dataKey="commits" name="Commits" stackId="c" fill={CHART_COLORS.bar} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="mergeCommits" name="Merge commits" stackId="c" fill={CHART_COLORS.mergeCommit} maxBarSize={24} radius={[4, 4, 0, 0]}
              stroke={CHART_COLORS.surface} strokeWidth={1} isAnimationActive={false} />
          </>}
        </ComposedChart>
      </ResponsiveContainer>
    </div>}
  </ChartCard>;
}

/** Shares of a whole (task status, PR outcome) as a donut with the total in the middle. */
export function DonutChart({ title, slices, unit, className }: {
  title: string; slices: Array<{ label: string; value: number; color: string }>; unit: string; className?: string;
}) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const data = slices.filter(slice => slice.value > 0).map(slice => ({ name: slice.label, value: slice.value, color: slice.color }));
  return <ChartCard title={title} className={className} legend={slices.map(slice => ({ label: slice.label, color: slice.color, value: slice.value }))}
    table={{ columns: [title, "Count"], rows: slices.map(slice => [slice.label, slice.value]) }}>
    {total === 0 ? <Empty>Nothing to show.</Empty> : <div className="relative h-48">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart accessibilityLayer>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="88%" paddingAngle={data.length > 1 ? 2 : 0}
            stroke={CHART_COLORS.surface} strokeWidth={2} isAnimationActive={false}>
            {data.map(slice => <Cell key={slice.name} fill={slice.color} />)}
          </Pie>
          <Tooltip content={<SimpleTooltip />} isAnimationActive={false} />
        </PieChart>
      </ResponsiveContainer>
      <p className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-semibold tabular-nums">{total}</span><span className="text-[11px] text-muted-foreground">{unit}</span>
      </p>
    </div>}
  </ChartCard>;
}

/** Linked vs not linked shares (100% bars) of tasks and commits. */
export function TraceabilityChart({ rows, className }: {
  rows: Array<{ label: string; linked: number; unlinked: number }>; className?: string;
}) {
  const data = rows.filter(row => row.linked + row.unlinked > 0);
  return <ChartCard title="Task traceability" className={className}
    legend={[{ label: "Linked to Git", color: REPORT_COLORS.blue }, { label: "Not linked", color: REPORT_COLORS.yellow }]}
    table={{ columns: ["Item", "Linked to Git", "Not linked"], rows: rows.map(row => [row.label, row.linked, row.unlinked]) }}>
    {data.length === 0 ? <Empty>No tasks or commits.</Empty> : <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" stackOffset="expand" margin={{ top: 4, right: 12, bottom: 0, left: 4 }} barCategoryGap="35%" accessibilityLayer>
          <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
          <XAxis type="number" tickFormatter={value => `${Math.round(Number(value) * 100)}%`} tickLine={false} axisLine={false} tick={AXIS_TICK} />
          <YAxis type="category" dataKey="label" width={92} tickLine={false} axisLine={false} tick={AXIS_TICK} />
          <Tooltip content={<SimpleTooltip />} cursor={{ fill: "var(--muted)", opacity: 0.6 }} isAnimationActive={false} />
          <Bar dataKey="linked" name="Linked to Git" stackId="t" fill={REPORT_COLORS.blue} maxBarSize={28} isAnimationActive={false} />
          <Bar dataKey="unlinked" name="Not linked" stackId="t" fill={REPORT_COLORS.yellow} maxBarSize={28}
            stroke={CHART_COLORS.surface} strokeWidth={1} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>}
  </ChartCard>;
}

const TOP_DEVELOPERS = 8;

/** The most active people by total commits (regular and merge stacked). */
export function DeveloperCommitsChart({ developers, className }: { developers: GitDeveloperActivityRow[]; className?: string }) {
  const active = developers.filter(row => totalCommits(row) > 0);
  const top = active.slice(0, TOP_DEVELOPERS);
  return <ChartCard title={active.length > TOP_DEVELOPERS ? `Commits by developer · top ${TOP_DEVELOPERS}` : "Commits by developer"} className={className}
    legend={[{ label: "Commits", color: CHART_COLORS.bar }, { label: "Merge commits", color: CHART_COLORS.mergeCommit }]}
    table={{ columns: ["Developer", "Commits", "Merge commits"], rows: top.map(row => [row.name, row.commits, row.mergeCommits]) }}>
    {top.length === 0 ? <Empty>No commits by developers.</Empty> : <div style={{ height: Math.max(120, top.length * 26 + 32) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={top} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 4 }} barCategoryGap="28%" accessibilityLayer>
          <CartesianGrid horizontal={false} stroke={CHART_COLORS.grid} />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS_TICK} />
          <YAxis type="category" dataKey="name" width={120} tickLine={false} axisLine={false} tick={AXIS_TICK}
            tickFormatter={(value: string) => value.length > 17 ? `${value.slice(0, 16)}…` : value} />
          <Tooltip content={<SimpleTooltip />} cursor={{ fill: "var(--muted)", opacity: 0.6 }} isAnimationActive={false} />
          <Bar dataKey="commits" name="Commits" stackId="d" fill={CHART_COLORS.bar} maxBarSize={16} isAnimationActive={false} />
          <Bar dataKey="mergeCommits" name="Merge commits" stackId="d" fill={CHART_COLORS.mergeCommit} maxBarSize={16} radius={[0, 4, 4, 0]}
            stroke={CHART_COLORS.surface} strokeWidth={1} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>}
  </ChartCard>;
}
