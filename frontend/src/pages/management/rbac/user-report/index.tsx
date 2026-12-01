import { userManagementReportApi } from "@/api/features/rbac/user-management-report.api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MainLayout } from "@/components/layout/MainLayout";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Building2, KeyRound, RefreshCw, ShieldAlert, Sparkles, Users } from "lucide-react";
import type { ReactNode } from "react";

function DistributionBars({ items }: { items: Array<{ name: string; count: number }> }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">No data available.</p>;
  const maximum = Math.max(1, ...items.map((item) => item.count));
  return (
    <div className="max-h-80 space-y-3 overflow-y-auto">
      {items.map((item) => (
        <div key={item.name} className="grid grid-cols-[minmax(6rem,9rem)_1fr_3rem] items-center gap-3 text-sm">
          <span className="truncate" title={item.name}>{item.name}</span>
          <div className="h-2.5 rounded-full bg-muted">
            <div className="h-2.5 rounded-full bg-primary" style={{ width: `${(item.count / maximum) * 100}%` }} />
          </div>
          <span className="text-right tabular-nums">{item.count.toLocaleString()}</span>
        </div>
      ))}
    </div>
  );
}

function ReportPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-lg">{title}</CardTitle></CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default function UserManagementReportPage() {
  const queryClient = useQueryClient();
  const reportQuery = useQuery({
    queryKey: ["user-management-report"],
    queryFn: userManagementReportApi.get,
    refetchOnMount: "always",
    refetchOnWindowFocus: "always",
    refetchInterval: 30_000,
  });
  const analysisMutation = useMutation({
    mutationFn: userManagementReportApi.analyze,
  });
  const report = reportQuery.data;
  const analysis = analysisMutation.data;
  const maximumRegistration = Math.max(1, ...(report?.monthlyRegistrations.map((item) => item.count) ?? []));

  const stats = report ? [
    { label: "Total accounts", value: report.totalUsers, icon: Users, note: "All user accounts" },
    { label: "Active", value: report.activeUsers, icon: Activity, note: "Currently enabled" },
    { label: "Inactive", value: report.inactiveUsers, icon: Users, note: "Currently disabled" },
    { label: "Locked", value: report.lockedUsers, icon: ShieldAlert, note: "Manually or temporarily locked accounts" },
  ] : [];

  return (
    <MainLayout pathName={{ users: "RBAC Management", report: "User Management Report" }}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-primary">RBAC MANAGEMENT</p>
            <h1 className="text-3xl font-bold">User Management Report</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Account status, role and department distribution, and registrations over the last 12 months.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => queryClient.invalidateQueries({ queryKey: ["user-management-report"] })} disabled={reportQuery.isFetching}>
              <RefreshCw className={`size-4 ${reportQuery.isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button onClick={() => analysisMutation.mutate()} disabled={analysisMutation.isPending || !report}>
              <Sparkles className="size-4" />
              {analysisMutation.isPending ? "Analyzing..." : "AI analysis"}
            </Button>
          </div>
        </header>

        {reportQuery.isPending && <p className="text-sm text-muted-foreground">Loading user report...</p>}
        {reportQuery.isError && (
          <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
            Could not load the user report. Check that you have USER_READ permission and try refreshing.
          </p>
        )}

        {report && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Account summary">
              {stats.map(({ label, value, icon: Icon, note }) => (
                <Card key={label}>
                  <CardContent className="flex items-start justify-between p-5">
                    <div>
                      <p className="text-sm text-muted-foreground">{label}</p>
                      <p className="mt-2 text-3xl font-semibold tabular-nums">{value.toLocaleString()}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
                    </div>
                    <Icon className="size-5 text-primary" />
                  </CardContent>
                </Card>
              ))}
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <ReportPanel title="Users by role">
                <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"><KeyRound className="size-4" />Users can have multiple roles.</div>
                <DistributionBars items={report.roleDistribution} />
              </ReportPanel>
              <ReportPanel title="Users by department">
                <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground"><Building2 className="size-4" />Users can belong to multiple departments.</div>
                <DistributionBars items={report.departmentDistribution} />
              </ReportPanel>
            </section>

            <ReportPanel title="New accounts by month">
              <p className="mb-4 text-sm text-muted-foreground">Based on account creation date; the current month may be incomplete.</p>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 xl:grid-cols-12">
                {report.monthlyRegistrations.map((item) => {
                  const month = new Date(`${item.month}-01T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "2-digit" });
                  const height = item.count === 0 ? 2 : Math.max(8, (item.count / maximumRegistration) * 100);
                  return (
                    <div key={item.month} className="flex min-w-0 flex-col items-center gap-2 text-xs">
                      <span className="tabular-nums">{item.count}</span>
                      <div className="flex h-24 w-full items-end rounded bg-muted p-1" aria-label={`${month}: ${item.count} accounts`}>
                        <div className="w-full rounded-sm bg-primary" style={{ height: `${height}%` }} />
                      </div>
                      <span className="truncate text-muted-foreground">{month}</span>
                    </div>
                  );
                })}
              </div>
            </ReportPanel>

            <ReportPanel title="AI report analysis">
              {analysisMutation.isError && (
                <p role="alert" className="mb-3 text-sm text-destructive">
                  AI analysis failed. Check the Gemini configuration or try again later.
                </p>
              )}
              {analysis ? (
                <div className="space-y-4">
                  <p>{analysis.summary}</p>
                  {!!analysis.highlights.length && (
                    <div><h3 className="mb-2 font-medium">Highlights</h3><ul className="list-disc space-y-1 pl-5 text-sm">{analysis.highlights.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div>
                  )}
                  {!!analysis.recommendations.length && (
                    <div><h3 className="mb-2 font-medium">Recommendations</h3><ul className="list-disc space-y-1 pl-5 text-sm">{analysis.recommendations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div>
                  )}
                  <p className="text-xs text-muted-foreground">AI observations are based on aggregate statistics and should be reviewed before acting.</p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Generate an AI analysis of the current aggregate report. No individual user information is sent to the AI service.</p>
              )}
            </ReportPanel>
          </>
        )}
      </div>
    </MainLayout>
  );
}
