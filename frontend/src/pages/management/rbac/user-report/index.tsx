import { userManagementReportApi } from "@/api/features/rbac/user-management-report.api";
import type { UserManagementReportFilters } from "@/api/features/rbac/user-management-report.api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MainLayout } from "@/components/layout/MainLayout";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Activity,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Filter,
  FileDown,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const initialFilters: UserManagementReportFilters = {
  page: 0,
  size: 10,
  sortBy: "createdAt",
  sortDirection: "DESC",
};

const chartTooltipStyle = {
  backgroundColor: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius)",
  color: "var(--popover-foreground)",
};

function formatCount(value: number) {
  return value.toLocaleString("en-US");
}

function formatDateTime(value: string | number) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })
    .format(new Date(`${value}T00:00:00`));
}

function formatMonth(month: string) {
  return new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" })
    .format(new Date(`${month}-01T00:00:00`));
}

function dateDaysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - (days - 1));
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

interface DistributionItem {
  id: number | null;
  name: string;
  count: number;
}

function CategoryAxisTick({
  x = 0,
  y = 0,
  payload,
}: {
  x?: number;
  y?: number;
  payload?: { value?: string };
}) {
  const label = String(payload?.value ?? "");
  const shortened = label.length > 25 ? `${label.slice(0, 24)}…` : label;
  return (
    <g transform={`translate(${x},${y})`}>
      <title>{label}</title>
      <text x={-8} y={4} textAnchor="end" fill="var(--foreground)" fontSize={13}>
        {shortened}
      </text>
    </g>
  );
}

function DistributionChart({
  items,
  label,
  height,
  onItemClick,
}: {
  items: DistributionItem[];
  label: string;
  height: number;
  onItemClick: (item: DistributionItem) => void;
}) {
  if (!items.length) {
    return <p className="py-12 text-center text-sm text-foreground/80">No data available.</p>;
  }
  return (
    <div role="group" aria-label={`${label}; select a bar to filter user details`} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={items}
          layout="vertical"
          margin={{ top: 8, right: 36, bottom: 8, left: 0 }}
          onClick={(state) => {
            const index = state?.activeTooltipIndex;
            const item = typeof index === "number"
              ? items[index]
              : items.find((entry) => entry.name === String(state?.activeLabel ?? ""));
            if (item) onItemClick(item);
          }}
        >
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis
            type="number"
            allowDecimals={false}
            tick={{ fontSize: 13, fill: "var(--foreground)" }}
            stroke="var(--foreground)"
          />
          <YAxis
            type="category"
            dataKey="name"
            width={184}
            tick={<CategoryAxisTick />}
            stroke="var(--foreground)"
          />
          <Tooltip
            contentStyle={chartTooltipStyle}
            formatter={(value) => [formatCount(Number(value)), "Users"]}
          />
          <Bar
            dataKey="count"
            name="Users"
            fill="var(--primary)"
            radius={[0, 4, 4, 0]}
            cursor="pointer"
          >
            <LabelList
              dataKey="count"
              position="right"
              fill="var(--foreground)"
              fontSize={13}
              formatter={(value) => formatCount(Number(value))}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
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
  const [filters, setFilters] = useState<UserManagementReportFilters>(initialFilters);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const userDetailsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const queryFilters = useMemo(
    () => ({ ...filters, search: debouncedSearch || undefined }),
    [filters, debouncedSearch],
  );
  const reportQuery = useQuery({
    queryKey: ["user-management-report", queryFilters],
    queryFn: () => userManagementReportApi.get(queryFilters),
    refetchOnWindowFocus: false,
  });
  const analysisMutation = useMutation({
    mutationFn: userManagementReportApi.analyze,
  });
  const report = reportQuery.data;
  const analysis = JSON.stringify(analysisMutation.variables) === JSON.stringify(queryFilters)
    ? analysisMutation.data
    : undefined;
  const activeFilterCount = [
    filters.fromDate,
    filters.toDate,
    filters.roleId,
    filters.departmentId,
    filters.status,
    filters.withoutDepartment,
    filters.activityStatus,
  ].filter(Boolean).length;

  const updateFilters = (updates: Partial<UserManagementReportFilters>) => {
    setFilters((current) => ({ ...current, ...updates, page: 0 }));
  };
  const clearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    updateFilters({
      fromDate: undefined,
      toDate: undefined,
      roleId: undefined,
      departmentId: undefined,
      status: undefined,
      withoutDepartment: undefined,
      activityStatus: undefined,
    });
  };
  const sortBy = (field: string) => {
    setFilters((current) => ({
      ...current,
      page: 0,
      sortBy: field,
      sortDirection: current.sortBy === field && current.sortDirection === "ASC" ? "DESC" : "ASC",
    }));
  };

  const periodLabel = filters.fromDate || filters.toDate
    ? `${filters.fromDate ? formatDate(filters.fromDate) : "Any start"} – ${filters.toDate ? formatDate(filters.toDate) : "Today"}`
    : "Last 12 months (including current month)";
  const stats = report ? [
    {
      label: "Users matching filters",
      value: report.totalUsers,
      icon: Users,
      note: "Same scope as the detail table",
      filter: {},
    },
    {
      label: "New users in period",
      value: report.newUsersInPeriod,
      icon: Users,
      note: periodLabel,
      comparison: `Previous period: ${formatCount(report.previousNewUsersInPeriod)}`,
      filter: {},
    },
    { label: "Active", value: report.activeUsers, icon: Activity, note: "Enabled and not locked", filter: { status: "ACTIVE" } },
    { label: "Inactive", value: report.inactiveUsers, icon: Users, note: "Disabled and not locked", filter: { status: "INACTIVE" } },
    { label: "Locked", value: report.lockedUsers, icon: ShieldAlert, note: "Locked accounts, counted exclusively", filter: { status: "LOCKED" } },
    {
      label: "Users without a department",
      value: report.usersWithoutDepartment,
      icon: Building2,
      note: "No department assigned",
      filter: { withoutDepartment: true, departmentId: undefined },
    },
    {
      label: "Never logged in",
      value: report.neverLoggedInUsers,
      icon: Users,
      note: "No recorded successful login",
      filter: { activityStatus: "NEVER_LOGGED_IN" as const },
    },
    {
      label: "Inactive > 90 days",
      value: report.inactiveOver90DaysUsers,
      icon: Activity,
      note: "Last login was over 90 days ago",
      filter: { activityStatus: "INACTIVE_90_DAYS" as const },
    },
  ] : [];

  const scrollToUserDetails = () => {
    window.requestAnimationFrame(() => userDetailsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const applyDrilldown = (nextFilters: Partial<UserManagementReportFilters>) => {
    if (Object.keys(nextFilters).length) updateFilters(nextFilters);
    scrollToUserDetails();
  };
  const handleDistributionClick = (kind: "role" | "department", item: DistributionItem) => {
    if (kind === "role" && item.id !== null) {
      applyDrilldown({ roleId: item.id });
    } else if (kind === "department" && item.id === null) {
      applyDrilldown({ departmentId: undefined, withoutDepartment: true });
    } else if (kind === "department" && item.id !== null) {
      applyDrilldown({ departmentId: item.id, withoutDepartment: false });
    }
  };
  const appliedFilters = [
    ...(filters.fromDate || filters.toDate
      ? [{
          id: "date",
          label: `Created: ${filters.fromDate ? formatDate(filters.fromDate) : "Any start"} – ${filters.toDate ? formatDate(filters.toDate) : "Today"}`,
          clear: () => updateFilters({ fromDate: undefined, toDate: undefined }),
        }]
      : []),
    ...(filters.roleId
      ? [{
          id: "role",
          label: `Role: ${report?.roles.find((role) => role.id === filters.roleId)?.name ?? "Selected"}`,
          clear: () => updateFilters({ roleId: undefined }),
        }]
      : []),
    ...(filters.departmentId
      ? [{
          id: "department",
          label: `Department: ${report?.departments.find((department) => department.id === filters.departmentId)?.name ?? "Selected"}`,
          clear: () => updateFilters({ departmentId: undefined }),
        }]
      : []),
    ...(filters.withoutDepartment
      ? [{
          id: "without-department",
          label: "No department",
          clear: () => updateFilters({ withoutDepartment: undefined }),
        }]
      : []),
    ...(filters.status
      ? [{
          id: "status",
          label: `Status: ${filters.status.charAt(0) + filters.status.slice(1).toLowerCase()}`,
          clear: () => updateFilters({ status: undefined }),
        }]
      : []),
    ...(filters.activityStatus
      ? [{
          id: "activity",
          label: filters.activityStatus === "NEVER_LOGGED_IN" ? "Never logged in" : "Inactive > 90 days",
          clear: () => updateFilters({ activityStatus: undefined }),
        }]
      : []),
    ...(debouncedSearch
      ? [{
          id: "search",
          label: `Search: ${debouncedSearch}`,
          clear: () => {
            setSearch("");
            setDebouncedSearch("");
          },
        }]
      : []),
  ];

  const exportFilteredUsers = async () => {
    setIsExporting(true);
    try {
      const csv = await userManagementReportApi.exportCsv(queryFilters);
      const url = URL.createObjectURL(csv);
      const link = document.createElement("a");
      link.href = url;
      link.download = `user-management-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Report CSV downloaded.");
    } catch {
      toast.error("Could not export the report. Try again.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <MainLayout pathName={{ users: "RBAC Management", report: "User Management Report" }}>
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-primary">RBAC MANAGEMENT</p>
            <h1 className="text-3xl font-bold">User Management Report</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              User status, role and department distribution, and account creation trends.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-foreground/80" aria-live="polite">
              Last updated: {reportQuery.dataUpdatedAt ? formatDateTime(reportQuery.dataUpdatedAt) : "Not yet"}
            </p>
            <Button
              variant="outline"
              onClick={exportFilteredUsers}
              disabled={!report || !report.totalElements || isExporting || reportQuery.isFetching}
              title="Export all users matching the current filters as CSV"
              aria-label="Export filtered users as CSV"
            >
              <FileDown className={`size-4 ${isExporting ? "animate-pulse" : ""}`} />
              {isExporting ? "Exporting..." : "Export CSV"}
            </Button>
            <Button
              variant="outline"
              onClick={() => reportQuery.refetch()}
              disabled={reportQuery.isFetching}
              title="Refresh report"
              aria-label="Refresh report"
            >
              <RefreshCw className={`size-4 ${reportQuery.isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button
              onClick={() => analysisMutation.mutate(queryFilters)}
              disabled={analysisMutation.isPending || !report}
            >
              <Sparkles className="size-4" />
              {analysisMutation.isPending ? "Analyzing..." : "AI analysis"}
            </Button>
          </div>
        </header>

        <section className="flex flex-col gap-3 sm:flex-row sm:items-center" aria-label="Report filters">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" aria-label={`Filters${activeFilterCount ? `, ${activeFilterCount} active` : ""}`}>
                <Filter className="size-4" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="ml-1 inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] space-y-4">
              <div>
                <h2 className="font-semibold">Filter users</h2>
                <p className="text-sm text-foreground/80">All summary values and rows use the same filters.</p>
              </div>
              <label className="block space-y-1 text-sm">
                <span>Role</span>
                <Select
                  value={filters.roleId ? String(filters.roleId) : "all"}
                  onValueChange={(value) => updateFilters({ roleId: value === "all" ? undefined : Number(value) })}
                >
                  <SelectTrigger aria-label="Filter by role" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All roles</SelectItem>
                    {report?.roles.map((role) => <SelectItem key={role.id} value={String(role.id)}>{role.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <label className="block space-y-1 text-sm">
                <span>Department</span>
                <Select
                  value={filters.withoutDepartment ? "none" : filters.departmentId ? String(filters.departmentId) : "all"}
                  onValueChange={(value) => {
                    if (value === "none") updateFilters({ departmentId: undefined, withoutDepartment: true });
                    else if (value === "all") updateFilters({ departmentId: undefined, withoutDepartment: undefined });
                    else updateFilters({ departmentId: Number(value), withoutDepartment: false });
                  }}
                >
                  <SelectTrigger aria-label="Filter by department" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All departments</SelectItem>
                    <SelectItem value="none">No department</SelectItem>
                    {report?.departments.map((department) => (
                      <SelectItem key={department.id} value={String(department.id)}>{department.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <label className="block space-y-1 text-sm">
                <span>Account status</span>
                <Select
                  value={filters.status ?? "all"}
                  onValueChange={(value) => updateFilters({ status: value === "all" ? undefined : value })}
                >
                  <SelectTrigger aria-label="Filter by account status" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="ACTIVE">Active</SelectItem>
                    <SelectItem value="INACTIVE">Inactive</SelectItem>
                    <SelectItem value="LOCKED">Locked</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <div className="space-y-1 text-sm">
                <span className="font-medium">User type</span>
                <p className="text-sm text-foreground/80">
                  Not available: the user model has no student, internal staff, or external staff classification.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={clearFilters}
                disabled={!activeFilterCount && !search}
              >
                Clear filters
              </Button>
            </PopoverContent>
          </Popover>
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              className="pl-9"
              placeholder="Search name, email, or username"
              aria-label="Search users by name, email, or username"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setFilters((current) => ({ ...current, page: 0 }));
              }}
            />
          </div>
        </section>

        <section
          className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4"
          aria-label="New users date range"
        >
          <div className="mr-auto min-w-48">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarDays className="size-4" aria-hidden="true" />
              New users in period
            </h2>
            <p className="mt-1 text-sm text-foreground/80">
              {filters.fromDate || filters.toDate
                ? `Selected range: ${periodLabel}`
                : "Default range: last 12 months, including the current month."}
            </p>
          </div>
          <label className="grid gap-1 text-sm font-medium">
            From
            <Input
              type="date"
              aria-label="Registration period start date"
              value={filters.fromDate ?? ""}
              max={filters.toDate || dateDaysAgo(1)}
              onChange={(event) => updateFilters({ fromDate: event.target.value || undefined })}
            />
          </label>
          <label className="grid gap-1 text-sm font-medium">
            To
            <Input
              type="date"
              aria-label="Registration period end date"
              value={filters.toDate ?? ""}
              min={filters.fromDate}
              max={dateDaysAgo(1)}
              onChange={(event) => updateFilters({ toDate: event.target.value || undefined })}
            />
          </label>
          <div className="flex flex-wrap gap-2" aria-label="Quick date ranges">
            {[7, 30, 90].map((days) => (
              <Button
                key={days}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => updateFilters({ fromDate: dateDaysAgo(days), toDate: dateDaysAgo(1) })}
              >
                {days} days
              </Button>
            ))}
            {(filters.fromDate || filters.toDate) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => updateFilters({ fromDate: undefined, toDate: undefined })}
              >
                Reset
              </Button>
            )}
          </div>
        </section>

        {reportQuery.isPending && (
          <div role="status" className="flex items-center gap-2 rounded-lg border p-6 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 animate-spin" />
            Loading user report...
          </div>
        )}
        {reportQuery.isError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 p-4 text-sm">
            <span className="text-destructive">Could not load the user report. Check that you have USER_READ permission.</span>
            <Button variant="outline" onClick={() => reportQuery.refetch()} disabled={reportQuery.isFetching}>
              Try again
            </Button>
          </div>
        )}

        {report && (
          <>
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Account summary">
              {stats.map(({ label, value, icon: Icon, note, comparison, filter }) => (
                <Card key={label}>
                  <button
                    type="button"
                    className="block w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => applyDrilldown(filter)}
                    aria-label={`Show ${label.toLowerCase()} in user details`}
                  >
                    <CardContent className="flex min-h-32 items-start justify-between gap-3 p-5">
                      <div>
                        <p className="text-sm font-medium text-foreground">{label}</p>
                        <p className="mt-2 text-3xl font-semibold tabular-nums">{formatCount(value)}</p>
                        <p className="mt-1 text-sm text-foreground/80">{note}</p>
                        {comparison && <p className="mt-1 text-sm text-foreground/80">{comparison}</p>}
                      </div>
                      <Icon className="size-5 shrink-0 text-foreground" aria-hidden="true" />
                    </CardContent>
                  </button>
                </Card>
              ))}
            </section>

            <section className="grid gap-4 xl:grid-cols-2">
              <ReportPanel title="Users by role">
                <div className="mb-3 flex items-center gap-2 text-sm text-foreground/80">
                  <KeyRound className="size-4" aria-hidden="true" />
                  A user may have multiple roles. Select a bar to filter user details.
                </div>
                <DistributionChart
                  items={report.roleDistribution}
                  label="Users by role"
                  height={240}
                  onItemClick={(item) => handleDistributionClick("role", item)}
                />
              </ReportPanel>
              <ReportPanel title="Users by department">
                <div className="mb-3 flex items-center gap-2 text-sm text-foreground/80">
                  <Building2 className="size-4" aria-hidden="true" />
                  Users may have multiple departments; “No department” counts users with none. Select a bar to filter.
                </div>
                <DistributionChart
                  items={report.departmentDistribution}
                  label="Users by department"
                  height={320}
                  onItemClick={(item) => handleDistributionClick("department", item)}
                />
              </ReportPanel>
            </section>

            <ReportPanel title="New users by month">
              <p className="mb-4 text-sm text-foreground/80">
                Based on account creation date and current filters; the current month may be incomplete.
              </p>
              {report.monthlyRegistrations.length ? (
                <div role="img" aria-label="New user registrations by month" className="h-80 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.monthlyRegistrations} margin={{ top: 8, right: 24, bottom: 8, left: 0 }}>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="month"
                        tickFormatter={formatMonth}
                        minTickGap={20}
                        padding={{ left: 24, right: 24 }}
                        tick={{ fontSize: 13, fill: "var(--foreground)" }}
                        stroke="var(--foreground)"
                      />
                      <YAxis allowDecimals={false} tick={{ fontSize: 13, fill: "var(--foreground)" }} stroke="var(--foreground)" />
                      <Tooltip
                        labelFormatter={(value) => formatMonth(String(value))}
                        formatter={(value) => [formatCount(Number(value)), "New users"]}
                        contentStyle={chartTooltipStyle}
                      />
                      <Bar
                        dataKey="count"
                        name="New users"
                        fill="var(--primary)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-foreground/80">No data available.</p>
              )}
            </ReportPanel>

            <div ref={userDetailsRef} className="scroll-mt-4">
            <ReportPanel title="User details">
              {appliedFilters.length > 0 && (
                <div className="mb-4 flex flex-wrap items-center gap-2" aria-label="Applied filters">
                  <span className="text-sm font-medium text-foreground">Applied filters:</span>
                  {appliedFilters.map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={filter.clear}
                      className="inline-flex max-w-full items-center gap-1 rounded-full border bg-muted/50 px-3 py-1 text-sm text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={`Remove ${filter.label} filter`}
                      title={`Remove ${filter.label} filter`}
                    >
                      <span className="truncate">{filter.label}</span>
                      <X className="size-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                  <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                    Clear all
                  </Button>
                </div>
              )}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>
                  {report.totalElements
                    ? `Showing ${report.page * report.size + 1}-${Math.min((report.page + 1) * report.size, report.totalElements)} of ${formatCount(report.totalElements)} users`
                    : "0 users"}
                </span>
                <label className="flex items-center gap-2">
                  Rows per page
                  <Select
                    value={String(filters.size)}
                    onValueChange={(value) => setFilters((current) => ({ ...current, size: Number(value), page: 0 }))}
                  >
                    <SelectTrigger aria-label="Rows per page" className="w-20"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[10, 20, 50].map((size) => <SelectItem key={size} value={String(size)}>{size}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </label>
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {[
                      ["name", "Name"],
                      ["email", "Email"],
                      ["username", "Username"],
                    ].map(([field, label]) => (
                      <TableHead key={field}>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                          aria-label={`Sort by ${label}`}
                          onClick={() => sortBy(field)}
                        >
                          {label}
                          {filters.sortBy === field
                            ? filters.sortDirection === "ASC" ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />
                            : null}
                        </button>
                      </TableHead>
                    ))}
                    <TableHead>Roles</TableHead>
                    <TableHead>Departments</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 font-medium hover:text-foreground"
                        aria-label="Sort by created date"
                        onClick={() => sortBy("createdAt")}
                      >
                        Created
                        {filters.sortBy === "createdAt"
                          ? filters.sortDirection === "ASC" ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />
                          : null}
                      </button>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.users.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">{user.name}</TableCell>
                      <TableCell>{user.email}</TableCell>
                      <TableCell>{user.username || "—"}</TableCell>
                      <TableCell>{user.roles.length ? user.roles.join(", ") : "—"}</TableCell>
                      <TableCell>{user.departments.length ? user.departments.join(", ") : "—"}</TableCell>
                      <TableCell>
                        <span className="inline-flex rounded-md border px-2 py-1 text-xs font-medium">
                          {user.status.charAt(0) + user.status.slice(1).toLowerCase()}
                        </span>
                      </TableCell>
                      <TableCell>{formatDateTime(user.createdAt)}</TableCell>
                    </TableRow>
                  ))}
                  {!report.users.length && (
                    <TableRow>
                      <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                        No data matches the current filters.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              <div className="mt-4 flex items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Previous page"
                  title="Previous page"
                  disabled={filters.page <= 0 || reportQuery.isFetching}
                  onClick={() => setFilters((current) => ({ ...current, page: Math.max(0, current.page - 1) }))}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <span className="min-w-24 text-center text-sm text-muted-foreground">
                  Page {report.totalPages ? report.page + 1 : 0} of {report.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label="Next page"
                  title="Next page"
                  disabled={filters.page + 1 >= report.totalPages || reportQuery.isFetching}
                  onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </ReportPanel>
            </div>

            <ReportPanel title="AI report analysis">
              {analysisMutation.isError
                && JSON.stringify(analysisMutation.variables) === JSON.stringify(queryFilters) && (
                <p role="alert" className="mb-3 text-sm text-destructive">
                  AI analysis failed. Check the Gemini configuration or try again later.
                </p>
              )}
              {analysis ? (
                <div className="space-y-4">
                  <p>{analysis.summary}</p>
                  {!!analysis.highlights.length && (
                    <div>
                      <h3 className="mb-2 font-medium">Highlights</h3>
                      <ul className="list-disc space-y-1 pl-5 text-sm">{analysis.highlights.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
                    </div>
                  )}
                  {!!analysis.recommendations.length && (
                    <div>
                      <h3 className="mb-2 font-medium">Recommendations</h3>
                      <ul className="list-disc space-y-1 pl-5 text-sm">{analysis.recommendations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    Analysis uses aggregate statistics from the current filters. No individual user information is sent to the AI service.
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Generate an AI analysis of the current aggregate report. No individual user information is sent to the AI service.
                </p>
              )}
            </ReportPanel>
          </>
        )}
      </div>
    </MainLayout>
  );
}
