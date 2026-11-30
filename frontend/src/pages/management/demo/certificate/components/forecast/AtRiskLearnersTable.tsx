import { formatDateNow } from "@/i18n/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  ForecastCourseOption,
  LearnerPredictionItem,
  LearnerPredictionPageResponse,
  LearnerPredictionQueryParams,
  PredictionRiskLevel,
} from "@/types";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";

interface AtRiskLearnersTableProps {
  data?: LearnerPredictionPageResponse;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  searchInput: string;
  onSearchInputChange: (val: string) => void;
  courseId?: number;
  courseOptions: ForecastCourseOption[];
  onCourseChange: (courseId?: number) => void;
  riskLevel?: PredictionRiskLevel;
  onRiskLevelChange: (level?: PredictionRiskLevel) => void;
  sortBy: NonNullable<LearnerPredictionQueryParams["sortBy"]>;
  sortDir: NonNullable<LearnerPredictionQueryParams["sortDir"]>;
  onSortChange: (
    sortBy: NonNullable<LearnerPredictionQueryParams["sortBy"]>,
    sortDir: NonNullable<LearnerPredictionQueryParams["sortDir"]>
  ) => void;
  page: number;
  onPageChange: (page: number) => void;
  onSelectLearner: (learner: LearnerPredictionItem) => void;
}

export function riskBadgeClass(risk: PredictionRiskLevel): string {
  switch (risk) {
    case "HIGH":
      return "bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100 font-semibold";
    case "MEDIUM":
      return "bg-slate-200 text-slate-900 border-slate-300 dark:bg-slate-700 dark:text-slate-100 dark:border-slate-600 font-medium";
    case "LOW":
    default:
      return "bg-background text-slate-600 border-slate-300 dark:text-slate-300 dark:border-slate-700";
  }
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? dateStr : formatDateNow(parsed);
}

function formatActivity(days: number | null, lastAt: string | null) {
  if (days === null || !lastAt) return "No activity";
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

function formatExamLabel(status: string, score: number | null) {
  if (status === "NO_ASSESSMENTS") return "No exams";
  if (score !== null && score !== undefined) {
    return `${score.toFixed(1)}/10 · ${status.replace("_", " ")}`;
  }
  return status.replaceAll("_", " ");
}

export default function AtRiskLearnersTable({
  data,
  isLoading,
  isError,
  isFetching,
  onRetry,
  searchInput,
  onSearchInputChange,
  courseId,
  courseOptions,
  onCourseChange,
  riskLevel,
  onRiskLevelChange,
  sortBy,
  sortDir,
  onSortChange,
  page,
  onPageChange,
  onSelectLearner,
}: AtRiskLearnersTableProps) {
  const items = data?.items ?? [];
  const totalElements = data?.totalElements ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const summary = data?.riskSummary;

  const sortValue = `${sortBy}:${sortDir}`;

  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
      {/* Header & Risk Quick Filter Pills */}
      <div className="space-y-4 border-b p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Learner Predictions & Early Warning
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Active uncertified enrollments ranked by dropout/non-completion
              risk. Select any learner for full breakdown and AI recommendations.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: undefined, label: "All", count: summary?.total },
                { key: "HIGH", label: "High Risk", count: summary?.high },
                { key: "MEDIUM", label: "Medium Risk", count: summary?.medium },
                { key: "LOW", label: "Low Risk", count: summary?.low },
              ] as const
            ).map((opt) => {
              const active = riskLevel === opt.key;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => onRiskLevelChange(opt.key)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                      : "border-border bg-background text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <span>{opt.label}</span>
                  {opt.count !== undefined && (
                    <span className="tabular-nums opacity-80">
                      ({opt.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Search, Course, Sort Controls */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search learners"
              className="pl-9"
              placeholder="Search student, email, course..."
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
            />
          </div>

          <select
            aria-label="Filter by course"
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={courseId !== undefined ? String(courseId) : "all"}
            onChange={(e) =>
              onCourseChange(
                e.target.value === "all" ? undefined : Number(e.target.value)
              )
            }
          >
            <option value="all">All courses</option>
            {courseOptions.map((c) => (
              <option key={c.courseId} value={String(c.courseId)}>
                {c.courseName} ({c.activeEnrollments})
              </option>
            ))}
          </select>

          <select
            aria-label="Sort learner predictions"
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={sortValue}
            onChange={(e) => {
              const [field, dir] = e.target.value.split(":") as [
                NonNullable<LearnerPredictionQueryParams["sortBy"]>,
                NonNullable<LearnerPredictionQueryParams["sortDir"]>,
              ];
              onSortChange(field, dir);
            }}
          >
            <option value="risk:desc">Sort: Highest Risk First</option>
            <option value="completion:asc">
              Sort: Lowest Completion Probability
            </option>
            <option value="completion:desc">
              Sort: Highest Completion Probability
            </option>
            <option value="certificate:asc">
              Sort: Lowest Certificate Probability
            </option>
            <option value="certificate:desc">
              Sort: Highest Certificate Probability
            </option>
            <option value="inactivity:desc">Sort: Longest Inactivity</option>
            <option value="progress:asc">Sort: Lowest Lesson Progress</option>
            <option value="student:asc">Sort: Student Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Content States */}
      {isLoading ? (
        <div className="space-y-3 p-4">
          {[1, 2, 3, 4, 5].map((idx) => (
            <div
              key={idx}
              className="h-12 animate-pulse rounded-lg bg-muted/60"
            />
          ))}
        </div>
      ) : isError ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 p-10 text-center"
        >
          <p className="text-sm font-medium text-foreground">
            Failed to load learner predictions
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={onRetry}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" />
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
          <Users className="size-8 text-muted-foreground" />
          <p className="font-medium text-foreground">
            No learners match the current criteria
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            Adjust your search, course filter, or risk level filter, or check
            back when new learners enroll in courses.
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-sm">
              <thead className="border-b bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Student</th>
                  <th className="px-4 py-3 text-left font-medium">Course</th>
                  <th className="px-4 py-3 text-left font-medium">Progress</th>
                  <th className="px-4 py-3 text-left font-medium">
                    Exam Status
                  </th>
                  <th className="px-4 py-3 text-left font-medium">
                    Last Activity
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    Completion Prob.
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    Cert. Prob.
                  </th>
                  <th className="px-4 py-3 text-center font-medium">Risk</th>
                  <th className="px-4 py-3 text-left font-medium">
                    Est. Completion
                  </th>
                  <th className="px-4 py-3 text-right font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((item) => (
                  <tr
                    key={item.enrollmentId}
                    onClick={() => onSelectLearner(item)}
                    className="cursor-pointer transition-colors hover:bg-muted/40"
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">
                        {item.studentName}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.studentEmail}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="max-w-52 truncate font-medium text-foreground">
                        {item.courseName}
                      </div>
                      {item.departmentName && (
                        <div className="text-xs text-muted-foreground">
                          {item.departmentName}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-slate-900 dark:bg-slate-100"
                            style={{
                              width: `${Math.min(100, Math.max(0, item.progressPercent))}%`,
                            }}
                          />
                        </div>
                        <span className="text-xs font-medium tabular-nums">
                          {item.progressPercent.toFixed(0)}%
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] tabular-nums text-muted-foreground">
                        {item.completedLessons}/{item.totalLessons} lessons
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatExamLabel(item.examStatus, item.examScore)}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      <div>
                        {formatActivity(
                          item.daysSinceLastActivity,
                          item.lastActivityAt
                        )}
                      </div>
                      {item.lastActivityAt && (
                        <div className="text-[11px] opacity-75">
                          {formatDate(item.lastActivityAt)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                      {item.sufficientData
                        ? `${item.completionProbability.toFixed(1)}%`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                      {item.sufficientData
                        ? `${item.certificateProbability.toFixed(1)}%`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] tracking-wide ${riskBadgeClass(
                          item.riskLevel
                        )}`}
                      >
                        {item.riskLevel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums text-muted-foreground">
                      {item.predictedCompletionDate
                        ? formatDate(item.predictedCompletionDate)
                        : "Not enough pace"}
                    </td>
                    <td
                      className="px-4 py-3 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onSelectLearner(item)}
                        className="h-8 gap-1 px-2.5 text-xs"
                      >
                        <Eye className="size-3.5" />
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground sm:flex-row">
            <span>
              Page {totalPages === 0 ? 0 : page + 1} of {totalPages} (
              {totalElements.toLocaleString()} learner(s))
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 0 || isFetching}
                onClick={() => onPageChange(Math.max(0, page - 1))}
                className="h-8 gap-1 px-2.5"
              >
                <ChevronLeft className="size-3.5" />
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page + 1 >= totalPages || isFetching}
                onClick={() => onPageChange(page + 1)}
                className="h-8 gap-1 px-2.5"
              >
                Next
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
