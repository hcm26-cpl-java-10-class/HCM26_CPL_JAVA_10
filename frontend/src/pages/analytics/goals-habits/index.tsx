import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { AnalyticsToolbar } from "@/pages/management/learning/reports/components/AnalyticsToolbar";
import { AiReportTriggerModal } from "@/pages/management/learning/reports/components/AiReportTriggerModal";
import { computePresetRange, dashboardApi } from "@/pages/management/learning/reports/dashboard-api";
import { exportGoalsHabitsExcel, exportGoalsHabitsPdf } from "@/pages/management/learning/reports/components/DashboardExport";
import type { AnalyticsFilterState, ReportingPeriodPreset } from "@/pages/management/learning/reports/types";
import { AnalyticsReportTabs } from "../components/AnalyticsReportTabs";
import { getRealGoalsAndHabitsData } from "../api/analytics-mapper";
import { HabitsKpiSection } from "./components/HabitsKpiSection";
import { PlannedVsActualChartSection } from "./components/PlannedVsActualChartSection";

export default function GoalsHabitsReportPage() {
  const initialRange = computePresetRange("LAST_30_DAYS");
  const [filter, setFilter] = useState<AnalyticsFilterState>({
    preset: "LAST_30_DAYS",
    startDate: initialRange.from,
    endDate: initialRange.to,
  });
  const [exportLang, setExportLang] = useState<"en" | "vi">("en");
  const [aiOpen, setAiOpen] = useState(false);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["analytics", "goals-habits", filter.startDate, filter.endDate],
    queryFn: ({ signal }) => getRealGoalsAndHabitsData(signal),
  });

  const exportQuery = useQuery({
    queryKey: ["learning-dashboard-goals-habits-export", filter.startDate, filter.endDate],
    queryFn: ({ signal }) => dashboardApi.goalsHabits({ from: filter.startDate, to: filter.endDate }, signal),
  });

  function handlePresetChange(next: ReportingPeriodPreset) {
    if (next === "CUSTOM") {
      setFilter((prev) => ({ ...prev, preset: "CUSTOM" }));
      return;
    }
    const range = computePresetRange(next);
    setFilter((prev) => ({ ...prev, preset: next, startDate: range.from, endDate: range.to }));
  }

  return (
    <MainLayout
      pathName={{
        "/analytics": "Analytics",
        "/analytics/goals-habits": "Goals & Habits",
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Page Header */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Goals & Habits Report
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Monitor your study time, daily learning consistency, streaks, and personal objectives.
          </p>
        </div>

        {/* Sub-navigation Tabs */}
        <AnalyticsReportTabs />

        <AnalyticsToolbar
          filter={filter}
          showCourseFilter={false}
          loading={isFetching || exportQuery.isFetching}
          exportLanguage={exportLang}
          onExportLanguageChange={setExportLang}
          onPresetChange={handlePresetChange}
          onFilterChange={setFilter}
          onRefresh={() => {
            void refetch();
            void exportQuery.refetch();
          }}
          onExportPdf={(lang) => exportQuery.data && exportGoalsHabitsPdf(exportQuery.data, lang)}
          onExportExcel={(lang) => exportQuery.data && exportGoalsHabitsExcel(exportQuery.data, lang)}
          onGenerateAi={() => setAiOpen(true)}
        />

        {isLoading ? (
          <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-blue-600" />
            <p className="text-sm">Loading goals and habits data...</p>
          </div>
        ) : isError || !data ? (
          <div className="bg-white dark:bg-card rounded-xl border border-red-200 dark:border-red-900/50 p-8 flex flex-col items-center justify-center gap-3 text-center">
            <AlertCircle className="size-8 text-red-500" />
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                Could not load Goals & Habits data
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                Please check your connection or permissions and try again.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="size-3.5 mr-1.5" />
              Retry
            </Button>
          </div>
        ) : (
          <>
            <HabitsKpiSection kpi={data.kpi} />
            <PlannedVsActualChartSection
              studyTimeComparison={data.studyTimeComparison}
            />
          </>
        )}
        <AiReportTriggerModal
          open={aiOpen}
          onOpenChange={setAiOpen}
          defaultTitle="Goals & Habits Report"
          from={filter.startDate}
          to={filter.endDate}
          sections={["STUDY", "OBJECTIVES"]}
        />
      </div>
    </MainLayout>
  );
}
