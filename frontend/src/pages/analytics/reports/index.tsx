import { MainLayout } from "@/components/layout/MainLayout";
import { usePermissions } from "@/hooks/usePermissions";
import { LearningReportsPanel } from "@/pages/management/learning/components/reports/LearningReportsPanel";

export default function AnalyticsReportsPage() {
  const { user } = usePermissions();

  return (
    <MainLayout
      pathName={{
        "/analytics": "Analytics",
        "/analytics/reports": "Personal Learning Reports",
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
        <LearningReportsPanel key={user.email} account={user.email} />
      </div>
    </MainLayout>
  );
}
