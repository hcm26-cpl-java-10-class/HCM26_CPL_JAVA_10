import { certificateForecastApi } from "@/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  downloadBlob,
  getFilenameFromHeader,
} from "@/components/datatable/util/dataio.utils";
import type {
  ForecastHorizonDays,
  LearnerPredictionItem,
  LearnerPredictionQueryParams,
  PredictionRiskLevel,
} from "@/types";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { BellRing, Download, RefreshCw, Send, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import AtRiskLearnersTable from "./AtRiskLearnersTable";
import ExpectedIssuanceChart from "./ExpectedIssuanceChart";
import ForecastOverviewCards from "./ForecastOverviewCards";
import LearnerPredictionDetailModal from "./LearnerPredictionDetailModal";

const PAGE_SIZE = 10;

export default function CertificateForecastTab() {
  const queryClient = useQueryClient();

  const [horizonDays, setHorizonDays] = useState<ForecastHorizonDays>(30);
  const [courseId, setCourseId] = useState<number | undefined>(undefined);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [riskLevel, setRiskLevel] = useState<PredictionRiskLevel | undefined>(
    undefined
  );
  const [sortBy, setSortBy] =
    useState<NonNullable<LearnerPredictionQueryParams["sortBy"]>>("risk");
  const [sortDir, setSortDir] =
    useState<NonNullable<LearnerPredictionQueryParams["sortDir"]>>("desc");
  const [page, setPage] = useState(0);
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<
    number | null
  >(null);

  const [bulkRemindOpen, setBulkRemindOpen] = useState(false);
  const [bulkRemindRisk, setBulkRemindRisk] =
    useState<PredictionRiskLevel>("HIGH");
  const [bulkMessage, setBulkMessage] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const overviewQuery = useQuery({
    queryKey: ["certificate-forecast", "overview", horizonDays, courseId],
    queryFn: () => certificateForecastApi.getOverview(horizonDays, courseId),
    staleTime: 60_000,
  });

  const learnersQuery = useQuery({
    queryKey: [
      "certificate-forecast",
      "learners",
      courseId,
      debouncedSearch,
      riskLevel,
      sortBy,
      sortDir,
      page,
      PAGE_SIZE,
    ],
    queryFn: () =>
      certificateForecastApi.getLearners({
        courseId,
        search: debouncedSearch || undefined,
        riskLevel,
        sortBy,
        sortDir,
        page,
        size: PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });

  const refreshMutation = useMutation({
    mutationFn: () => certificateForecastApi.refresh(courseId),
    onSuccess: (res) => {
      toast.success(
        `Forecast refreshed: ${res.snapshotsSaved} prediction snapshot(s) updated.`
      );
      void queryClient.invalidateQueries({
        queryKey: ["certificate-forecast"],
      });
    },
    onError: () => {
      toast.error("Failed to refresh prediction snapshots.");
    },
  });

  const bulkRemindMutation = useMutation({
    mutationFn: () =>
      certificateForecastApi.sendBulkReminders({
        courseId,
        riskLevel: bulkRemindRisk,
        message: bulkMessage.trim() || undefined,
      }),
    onSuccess: (res) => {
      toast.success(
        res.sentCount > 0
          ? `Learning reminders sent to ${res.sentCount} ${bulkRemindRisk}-risk learner(s).`
          : `No ${bulkRemindRisk}-risk learners found in the selected scope.`
      );
      setBulkRemindOpen(false);
      setBulkMessage("");
    },
    onError: () => {
      toast.error("Failed to send bulk learning reminders.");
    },
  });

  const handleExportCsv = async () => {
    try {
      setExportingCsv(true);
      const res = await certificateForecastApi.exportLearnersCsv({
        courseId,
        search: debouncedSearch || undefined,
        riskLevel,
        sortBy,
        sortDir,
      });
      const filename = getFilenameFromHeader(
        res.headers?.["content-disposition"]
      );
      downloadBlob(res.data, filename || "certificate-forecast-learners.csv");
      toast.success("At-risk forecast report exported (CSV).");
    } catch {
      toast.error("Failed to export forecast CSV.");
    } finally {
      setExportingCsv(false);
    }
  };

  const handleCourseChange = (nextCourseId?: number) => {
    setCourseId(nextCourseId);
    setPage(0);
  };

  const handleRiskLevelChange = (nextRisk?: PredictionRiskLevel) => {
    setRiskLevel(nextRisk);
    setPage(0);
  };

  const handleSortChange = (
    nextSortBy: NonNullable<LearnerPredictionQueryParams["sortBy"]>,
    nextSortDir: NonNullable<LearnerPredictionQueryParams["sortDir"]>
  ) => {
    setSortBy(nextSortBy);
    setSortDir(nextSortDir);
    setPage(0);
  };

  const handleSelectLearner = (learner: LearnerPredictionItem) => {
    setSelectedEnrollmentId(learner.enrollmentId);
  };

  const courseOptions = overviewQuery.data?.courseOptions ?? [];

  return (
    <div className="space-y-5">
      {/* Forecast Section Header */}
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex size-7 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
              <Sparkles className="size-4" />
            </span>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Certificate Forecast
            </h2>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            AI-Powered Certificate Prediction &amp; Early Warning
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Scope forecast by course"
            className="h-9 min-w-44 rounded-md border bg-background px-3 text-sm"
            value={courseId !== undefined ? String(courseId) : "all"}
            onChange={(e) =>
              handleCourseChange(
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

          <Button
            size="sm"
            variant="outline"
            disabled={(overviewQuery.data?.atRiskLearners ?? 0) === 0}
            onClick={() => {
              setBulkRemindRisk(riskLevel ?? "HIGH");
              setBulkRemindOpen(true);
            }}
            className="h-9 gap-1.5"
          >
            <BellRing className="size-3.5" />
            Bulk Remind
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={exportingCsv}
            onClick={() => void handleExportCsv()}
            className="h-9 gap-1.5"
          >
            <Download className="size-3.5" />
            {exportingCsv ? "Exporting..." : "Export CSV"}
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={refreshMutation.isPending}
            onClick={() => refreshMutation.mutate()}
            className="h-9 gap-1.5"
          >
            <RefreshCw
              className={`size-3.5 ${refreshMutation.isPending ? "animate-spin" : ""}`}
            />
            {refreshMutation.isPending ? "Refreshing..." : "Refresh Forecast"}
          </Button>
        </div>
      </section>

      {/* Error State for Overview */}
      {overviewQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 rounded-xl border p-8 text-center"
        >
          <p className="text-sm font-medium text-foreground">
            Unable to load Certificate Forecast overview.
          </p>
          <p className="text-xs text-muted-foreground">
            Ensure your account has administrative or instructor access to
            forecast analytics.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void overviewQuery.refetch()}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" />
            Retry
          </Button>
        </div>
      ) : (
        <>
          <ForecastOverviewCards
            overview={overviewQuery.data}
            isLoading={overviewQuery.isPending}
          />

          <ExpectedIssuanceChart
            overview={overviewQuery.data}
            horizonDays={horizonDays}
            onHorizonChange={setHorizonDays}
            isLoading={overviewQuery.isPending}
          />
        </>
      )}

      <AtRiskLearnersTable
        data={learnersQuery.data}
        isLoading={learnersQuery.isPending}
        isError={learnersQuery.isError}
        isFetching={learnersQuery.isFetching}
        onRetry={() => void learnersQuery.refetch()}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        courseId={courseId}
        courseOptions={courseOptions}
        onCourseChange={handleCourseChange}
        riskLevel={riskLevel}
        onRiskLevelChange={handleRiskLevelChange}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={handleSortChange}
        page={page}
        onPageChange={setPage}
        onSelectLearner={handleSelectLearner}
      />

      <LearnerPredictionDetailModal
        enrollmentId={selectedEnrollmentId}
        onClose={() => setSelectedEnrollmentId(null)}
      />

      {/* Bulk Remind Confirmation Dialog */}
      <Dialog open={bulkRemindOpen} onOpenChange={setBulkRemindOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BellRing className="size-5" />
              Send Bulk Learning Reminders
            </DialogTitle>
            <DialogDescription>
              Sends an in-app progress reminder via Notification Service to
              matching active learners (deduplicated once per day per
              enrollment).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 text-sm">
            <div className="space-y-1">
              <label
                htmlFor="bulk-remind-risk"
                className="text-xs font-medium text-muted-foreground"
              >
                Target risk level
              </label>
              <select
                id="bulk-remind-risk"
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={bulkRemindRisk}
                onChange={(e) =>
                  setBulkRemindRisk(e.target.value as PredictionRiskLevel)
                }
              >
                <option value="HIGH">
                  High Risk ({overviewQuery.data?.highRiskLearners ?? 0})
                </option>
                <option value="MEDIUM">
                  Medium Risk ({overviewQuery.data?.mediumRiskLearners ?? 0})
                </option>
                <option value="LOW">
                  Low Risk ({overviewQuery.data?.lowRiskLearners ?? 0})
                </option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="bulk-remind-msg"
                className="text-xs font-medium text-muted-foreground"
              >
                Custom message (optional)
              </label>
              <Input
                id="bulk-remind-msg"
                placeholder="Leave blank to use tailored per-learner progress message"
                value={bulkMessage}
                onChange={(e) => setBulkMessage(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkRemindOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={bulkRemindMutation.isPending}
              className="gap-1.5 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              onClick={() => bulkRemindMutation.mutate()}
            >
              <Send className="size-3.5" />
              {bulkRemindMutation.isPending ? "Sending..." : "Send Reminders"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
