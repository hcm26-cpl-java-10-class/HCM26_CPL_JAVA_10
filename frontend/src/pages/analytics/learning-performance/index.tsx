import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { AnalyticsToolbar } from "@/pages/management/learning/reports/components/AnalyticsToolbar";
import { AiReportTriggerModal } from "@/pages/management/learning/reports/components/AiReportTriggerModal";
import { computePresetRange, dashboardApi } from "@/pages/management/learning/reports/dashboard-api";
import { exportPerformanceExcel, exportPerformancePdf } from "@/pages/management/learning/reports/components/DashboardExport";
import type { AnalyticsFilterState, ReportingPeriodPreset } from "@/pages/management/learning/reports/types";
import { AnalyticsReportTabs } from "../components/AnalyticsReportTabs";
import { getRealLearningPerformanceData } from "../api/analytics-mapper";
import { KpiSection } from "./components/KpiSection";
import { CourseAnalyticsSection } from "./components/CourseAnalyticsSection";
import { RoadmapSection } from "./components/RoadmapSection";
import { CourseProgressList } from "./components/CourseProgressList";
import { AssessmentSection } from "./components/AssessmentSection";

export default function LearningPerformanceReportPage() {
  const initialRange = computePresetRange("LAST_30_DAYS");
  const [filter, setFilter] = useState<AnalyticsFilterState>({
    preset: "LAST_30_DAYS",
    startDate: initialRange.from,
    endDate: initialRange.to,
    courseId: "ALL",
  });
  const [exportLang, setExportLang] = useState<"en" | "vi">("en");
  const [aiOpen, setAiOpen] = useState(false);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["analytics", "learning-performance", filter.startDate, filter.endDate, filter.courseId],
    queryFn: ({ signal }) => getRealLearningPerformanceData(signal),
  });

  const exportQuery = useQuery({
    queryKey: ["learning-dashboard-performance-export", filter.startDate, filter.endDate, filter.courseId],
    queryFn: ({ signal }) =>
      dashboardApi.performance(
        {
          from: filter.startDate,
          to: filter.endDate,
          courseId: filter.courseId && filter.courseId !== "ALL" ? Number(filter.courseId) : undefined,
        },
        signal,
      ),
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
        "/analytics/learning-performance": "Learning Performance",
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Page Header */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Learning Performance Report
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track your learning progress, course completion, and career roadmap milestones.
          </p>
        </div>

        {/* Sub-navigation Tabs */}
        <AnalyticsReportTabs />

        <AnalyticsToolbar
          filter={filter}
          showCourseFilter={true}
          courses={(exportQuery.data?.courses ?? []).map((c) => ({ id: c.id, name: c.name }))}
          loading={isFetching || exportQuery.isFetching}
          exportLanguage={exportLang}
          onExportLanguageChange={setExportLang}
          onPresetChange={handlePresetChange}
          onFilterChange={setFilter}
          onRefresh={() => {
            void refetch();
            void exportQuery.refetch();
          }}
          onExportPdf={(lang) => exportQuery.data && exportPerformancePdf(exportQuery.data, lang)}
          onExportExcel={(lang) => exportQuery.data && exportPerformanceExcel(exportQuery.data, lang)}
          onGenerateAi={() => setAiOpen(true)}
        />

        {isLoading ? (
          <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-blue-600" />
            <p className="text-sm">Loading learning performance data...</p>
          </div>
        ) : isError || !data ? (
          <div className="bg-white dark:bg-card rounded-xl border border-red-200 dark:border-red-900/50 p-8 flex flex-col items-center justify-center gap-3 text-center">
            <AlertCircle className="size-8 text-red-500" />
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                Could not load Learning Performance data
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
            <KpiSection kpi={data.kpi} />
            <CourseAnalyticsSection
              kpi={data.kpi}
              progressOverTime={data.progressOverTime}
            />
            <RoadmapSection roadmap={data.roadmap} />
            <CourseProgressList courses={data.courses} />
            <AssessmentSection assessment={data.assessment} />
          </>
        )}
        <AiReportTriggerModal
          open={aiOpen}
          onOpenChange={setAiOpen}
          defaultTitle="Learning Performance Report"
          from={filter.startDate}
          to={filter.endDate}
          sections={["OVERVIEW", "COURSES", "ROADMAP", "ASSESSMENTS"]}
        />
      </div>
    </MainLayout>
  );
}
