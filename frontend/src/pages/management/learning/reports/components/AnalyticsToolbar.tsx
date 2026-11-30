import { useMemo } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, Download, Sparkles, ChevronDown, FileText, FileSpreadsheet, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AnalyticsFilterState, ReportingPeriodPreset } from "../types";

export interface AnalyticsCourseOption {
  id: number;
  name: string;
}

interface AnalyticsToolbarProps {
  filter: AnalyticsFilterState;
  showCourseFilter?: boolean;
  courses?: AnalyticsCourseOption[];
  loading?: boolean;
  exportLanguage?: "en" | "vi";
  isAiProviderEnabled?: boolean;
  onFilterChange: (next: AnalyticsFilterState) => void;
  onPresetChange: (preset: ReportingPeriodPreset) => void;
  onRefresh: () => void;
  onExportPdf: (lang: "en" | "vi") => void;
  onExportExcel: (lang: "en" | "vi") => void;
  onExportLanguageChange?: (lang: "en" | "vi") => void;
  onGenerateAi: () => void;
}

const PRESET_OPTIONS: { value: ReportingPeriodPreset; label: string }[] = [
  { value: "THIS_WEEK", label: "This Week" },
  { value: "THIS_MONTH", label: "This Month" },
  { value: "LAST_30_DAYS", label: "Last 30 Days" },
  { value: "THIS_QUARTER", label: "This Quarter" },
  { value: "CUSTOM", label: "Custom Date Range" },
];

function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return "—";
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AnalyticsToolbar({
  filter,
  showCourseFilter = false,
  courses = [],
  loading = false,
  exportLanguage = "en",
  isAiProviderEnabled = true,
  onFilterChange,
  onPresetChange,
  onRefresh,
  onExportPdf,
  onExportExcel,
  onExportLanguageChange,
  onGenerateAi,
}: AnalyticsToolbarProps) {
  const formattedRange = useMemo(
    () => `${formatDisplayDate(filter.startDate)} – ${formatDisplayDate(filter.endDate)}`,
    [filter.startDate, filter.endDate],
  );

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left cluster: ReportingPeriod dropdown, optional Custom dates, optional Course filter */}
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Reporting period"
            value={filter.preset}
            onChange={(e) => onPresetChange(e.target.value as ReportingPeriodPreset)}
            className="h-9 rounded-md border bg-background px-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {PRESET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {filter.preset === "CUSTOM" && (
            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                aria-label="Start Date"
                value={filter.startDate}
                max={filter.endDate}
                onChange={(e) =>
                  onFilterChange({
                    ...filter,
                    startDate: e.target.value,
                  })
                }
                className="h-9 w-auto text-sm"
              />
              <span className="text-xs text-muted-foreground">–</span>
              <Input
                type="date"
                aria-label="End Date"
                value={filter.endDate}
                min={filter.startDate}
                onChange={(e) =>
                  onFilterChange({
                    ...filter,
                    endDate: e.target.value,
                  })
                }
                className="h-9 w-auto text-sm"
              />
            </div>
          )}

          {showCourseFilter && (
            <select
              aria-label="Filter by course"
              value={filter.courseId ?? "ALL"}
              onChange={(e) =>
                onFilterChange({
                  ...filter,
                  courseId: e.target.value || "ALL",
                })
              }
              className="h-9 max-w-[220px] rounded-md border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="ALL">All Enrolled Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Right cluster: Refresh, Export dropdown, Generate AI Report */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh Data"
            title="Refresh Data"
            className="h-9 w-9 p-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className="h-9 gap-1.5">
                <Download className="h-4 w-4" />
                <span>Export</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel className="flex items-center justify-between text-xs">
                <span>Export Language</span>
                <div className="inline-flex rounded border bg-muted p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onExportLanguageChange?.("en")}
                    className={`rounded px-1.5 py-0.5 ${
                      exportLanguage === "en"
                        ? "bg-background font-semibold shadow-sm"
                        : "text-muted-foreground"
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportLanguageChange?.("vi")}
                    className={`rounded px-1.5 py-0.5 ${
                      exportLanguage === "vi"
                        ? "bg-background font-semibold shadow-sm"
                        : "text-muted-foreground"
                    }`}
                  >
                    VI
                  </button>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onExportPdf(exportLanguage)} className="cursor-pointer gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span>Export PDF</span>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onExportExcel(exportLanguage)} className="cursor-pointer gap-2">
                <FileSpreadsheet className="h-4 w-4 text-muted-foreground" />
                <span>Export Excel (.xlsx)</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button asChild size="sm" variant="outline" className="h-9 gap-1.5" title="View Saved AI Reports">
            <Link to="/analytics/reports">
              <History className="h-4 w-4" />
              <span className="hidden sm:inline">Saved Reports</span>
            </Link>
          </Button>

          <span
            title={!isAiProviderEnabled ? "AI Report service is currently disabled" : undefined}
          >
            <Button
              size="sm"
              onClick={onGenerateAi}
              disabled={!isAiProviderEnabled}
              className="h-9 gap-1.5 border border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900/70"
            >
              <Sparkles className="h-4 w-4" />
              <span>Generate AI Report</span>
            </Button>
          </span>
        </div>
      </div>

      {/* Actual reporting date range */}
      <p className="text-xs text-muted-foreground">
        Showing data for: <span className="font-medium text-foreground">{formattedRange}</span>
      </p>
    </div>
  );
}
