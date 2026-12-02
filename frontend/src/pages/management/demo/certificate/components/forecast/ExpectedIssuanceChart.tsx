import type {
  ForecastHorizonDays,
  ForecastOverviewResponse,
} from "@/types";
import { CalendarClock, Info } from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface ExpectedIssuanceChartProps {
  overview?: ForecastOverviewResponse;
  horizonDays: ForecastHorizonDays;
  onHorizonChange: (horizon: ForecastHorizonDays) => void;
  isLoading: boolean;
}

const HORIZONS: ForecastHorizonDays[] = [7, 14, 30];

export default function ExpectedIssuanceChart({
  overview,
  horizonDays,
  onHorizonChange,
  isLoading,
}: ExpectedIssuanceChartProps) {
  const series = overview?.issuanceSeries ?? [];
  const hasAnyValues = series.some(
    (p) => (p.actualIssued ?? 0) > 0 || (p.predictedIssued ?? 0) > 0
  );

  return (
    <section className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarClock className="size-4 text-muted-foreground" />
            <h2 className="text-base font-semibold text-foreground">
              Expected Certificate Issuance
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Recent actual certificates issued (past 7 days) contrasted with
            projected issuances over the next {horizonDays} days.
          </p>
        </div>

        {/* Horizon Selector */}
        <div
          role="group"
          aria-label="Forecast horizon"
          className="inline-flex rounded-lg border bg-muted/40 p-1"
        >
          {HORIZONS.map((days) => {
            const active = horizonDays === days;
            return (
              <button
                key={days}
                type="button"
                onClick={() => onHorizonChange(days)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Next {days} days
              </button>
            );
          })}
        </div>
      </div>

      {/* Explicit Actual vs Forecast disclaimer */}
      <div className="mt-3 flex items-start gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        <span>
          <strong>Actual Issued</strong> reflects real records in the
          certificates table. <strong>Predicted Issuance</strong> is a
          statistical forecast only and does not automatically issue
          certificates.
        </span>
      </div>

      <div className="mt-5 h-72 w-full">
        {isLoading ? (
          <div className="h-full w-full animate-pulse rounded-lg bg-muted/60" />
        ) : series.length === 0 || !hasAnyValues ? (
          <div className="flex h-full flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center">
            <p className="text-sm font-medium text-foreground">
              No issuance or forecast activity in this window
            </p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              There are currently no recent issuances or learners with
              sufficient learning velocity projected to complete within the next{" "}
              {horizonDays} days.
            </p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={series}
              margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#e2e8f0"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#64748b" }}
                tickLine={false}
                axisLine={{ stroke: "#cbd5e1" }}
                interval="preserveStartEnd"
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: "#64748b" }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#ffffff",
                  borderColor: "#cbd5e1",
                  borderRadius: "0.5rem",
                  fontSize: "12px",
                  color: "#0f172a",
                }}
                labelFormatter={(_label, payload) => {
                  const row = payload?.[0]?.payload;
                  if (!row) return "";
                  const tag =
                    row.dataType === "ACTUAL"
                      ? "Actual Issued"
                      : row.dataType === "TODAY"
                        ? "Today (Actual & Forecast)"
                        : "Forecast Estimate";
                  return `${row.date} · ${tag}`;
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
              <Bar
                dataKey="actualIssued"
                name="Actual Issued"
                fill="#0f172a"
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
              />
              <Bar
                dataKey="predictedIssued"
                name="Predicted Issuance (Forecast)"
                fill="#94a3b8"
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
              />
              <Line
                type="monotone"
                dataKey="cumulativePredicted"
                name="Cumulative Forecast"
                stroke="#334155"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
