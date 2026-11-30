import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Loader2, RefreshCw } from "lucide-react";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { AnalyticsReportTabs } from "../components/AnalyticsReportTabs";
import { getRealLearningMilestonesData } from "../api/analytics-mapper";
import { PersonalBestsSection } from "./components/PersonalBestsSection";
import { MilestoneShowcaseSection } from "./components/MilestoneShowcaseSection";
import { AchievementTimelineSection } from "./components/AchievementTimelineSection";
import { MonthlySummarySection } from "./components/MonthlySummarySection";

export default function LearningMilestonesReportPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["analytics", "milestones"],
    queryFn: ({ signal }) => getRealLearningMilestonesData(signal),
  });

  return (
    <MainLayout
      pathName={{
        "/analytics": "Analytics",
        "/analytics/milestones": "Learning Milestones",
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Page Header */}
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Learning Milestones & Achievements
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Celebrate your learning breakthroughs, track unlocked badges, and view your all-time personal records.
          </p>
        </div>

        {/* Sub-navigation Tabs */}
        <AnalyticsReportTabs />

        {isLoading ? (
          <div className="bg-white dark:bg-card rounded-xl border border-gray-200 dark:border-border p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="size-6 animate-spin text-blue-600" />
            <p className="text-sm">Loading learning milestones data...</p>
          </div>
        ) : isError || !data ? (
          <div className="bg-white dark:bg-card rounded-xl border border-red-200 dark:border-red-900/50 p-8 flex flex-col items-center justify-center gap-3 text-center">
            <AlertCircle className="size-8 text-red-500" />
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                Could not load Learning Milestones data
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
            {/* Block 1: Personal Best Records (4-col Grid) */}
            <PersonalBestsSection records={data.personalBests} />

            {/* Block 2: Milestone Showcase (Full-width) */}
            <MilestoneShowcaseSection milestones={data.milestones} />

            {/* Block 3 & 4: Achievement Timeline & Monthly Summary (7 : 5 Grid) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7">
                <AchievementTimelineSection milestones={data.milestones} />
              </div>
              <div className="lg:col-span-5">
                <MonthlySummarySection monthlySummary={data.monthlySummary} />
              </div>
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
}
