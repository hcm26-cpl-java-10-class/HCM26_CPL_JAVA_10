import { userAnomalyDetectionApi, type UserAnomalyCandidate } from "@/api/features/rbac/user-anomaly-detection.api";
import { userApi } from "@/api/features/rbac/user.api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MainLayout } from "@/components/layout/MainLayout";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { FilterPopover } from "@/components/datatable/toolbar/filter/FilterPopover";
import { SearchInput } from "@/components/datatable/toolbar/SearchInput";
import { usePermissions } from "@/hooks/usePermissions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  UnlockKeyhole,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { normalizeRole } from "@/utils/rbac.utils";
import type { FieldSchema } from "@/types";
import { SessionDeviceAnomalyTab } from "./SessionDeviceAnomalyTab";

const REPORT_QUERY_KEY = ["ai-abnormal-user-detection"];
const SESSION_EVENTS_QUERY_KEY = [...REPORT_QUERY_KEY, "session-events"];
const PAGE_SIZE = 10;
const LOCKED_ACCOUNTS_PAGE_SIZE = 10;
type LockedAccountsFilter = "ALL" | "ADMIN_REQUIRED" | "FAILED_PASSWORD_ADMIN_UNLOCK";
const ANOMALY_TABLE_CLASS = "w-full min-w-[1410px] table-fixed border-separate border-spacing-0";
const ANOMALY_HEADER_CLASS = "bg-background [&>tr>th]:overflow-hidden [&>tr>th]:text-ellipsis [&>tr>th]:whitespace-nowrap";
const ANOMALY_ROW_CLASS = "group h-[72px] odd:bg-accent even:bg-background [&>td]:h-[72px] [&>td]:max-h-[72px] [&>td]:overflow-hidden [&>td]:text-ellipsis [&>td]:whitespace-nowrap";
const anomalyFilterFields: FieldSchema[] = [
  {
    name: "severity",
    label: "Severity",
    type: "select",
    filterable: true,
    filterType: "select",
    filterOptions: [
      { label: "High", value: "HIGH" },
      { label: "Medium", value: "MEDIUM" },
      { label: "Low", value: "LOW" },
    ],
  },
  {
    name: "accountStatus",
    label: "Account status",
    type: "select",
    filterable: true,
    filterType: "select",
    filterOptions: [
      { label: "Locked", value: "true" },
      { label: "Not locked", value: "false" },
      { label: "Requires Admin unlock (repeated failed passwords)", value: "LOGIN_PROTECTION" },
    ],
  },
  {
    name: "triggeredRule",
    label: "Triggered threshold",
    type: "select",
    filterable: true,
    filterType: "select",
    filterOptions: [
      { label: "15 minutes", value: "15_MINUTES" },
      { label: "24 hours", value: "24_HOURS" },
      { label: "7 days", value: "7_DAYS" },
      { label: "Successful login after failures", value: "SUCCESS_AFTER_FAILURES" },
    ],
  },
  {
    name: "lastActivity",
    label: "Last activity",
    type: "date",
    filterable: true,
    filterType: "dateRange",
  },
];

type AnomalyFilterValues = Record<string, unknown> & {
  severity?: string[];
  accountStatus?: string[];
  triggeredRule?: string[];
  lastActivity?: { from?: string; to?: string };
};

type SortField = "severity" | "lastActivity";
type ConfirmationAction = {
  type: "lock" | "unlock" | "reset";
  userId: number;
  email: string;
};

function formatDateTime(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
}

function formatRelativeTime(value: string) {
  const deltaSeconds = Math.round((new Date(value).getTime() - Date.now()) / 1000);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, seconds] of units) {
    if (Math.abs(deltaSeconds) >= seconds) {
      return formatter.format(Math.round(deltaSeconds / seconds), unit);
    }
  }
  return formatter.format(deltaSeconds, "second");
}

function FailedAttemptCounts({
  candidate,
  thresholds,
}: {
  candidate: { peakFailed15Minutes: number; peakFailed24Hours: number; peakFailed7Days: number };
  thresholds: { failures15Minutes: number; failures24Hours: number; failures7Days: number };
}) {
  const counts = [
    { value: candidate.peakFailed15Minutes, threshold: thresholds.failures15Minutes },
    { value: candidate.peakFailed24Hours, threshold: thresholds.failures24Hours },
    { value: candidate.peakFailed7Days, threshold: thresholds.failures7Days },
  ];
  const countClass = (index: number) => counts[index].value >= counts[index].threshold
    ? "text-right font-semibold text-amber-800 dark:text-amber-300"
    : "text-right text-muted-foreground";

  return (
    <span className="grid w-[9.5rem] grid-cols-[1fr_0.75rem_1fr_0.75rem_1fr] items-center tabular-nums" aria-label={counts.map((count) => count.value).join(" / ")}>
      <span className={countClass(0)}>{counts[0].value}</span>
      <span className="text-center text-muted-foreground">/</span>
      <span className={countClass(1)}>{counts[1].value}</span>
      <span className="text-center text-muted-foreground">/</span>
      <span className={countClass(2)}>{counts[2].value}</span>
    </span>
  );
}

function getTriggerSignal(
  candidate: {
    signals: string[];
    triggeredRule: "15_MINUTES" | "24_HOURS" | "7_DAYS" | "SUCCESS_AFTER_FAILURES" | null;
    triggeredAt: string | null;
    currentFailuresLast15Minutes: number;
    currentFailuresLast24Hours: number;
    currentFailuresLast7Days: number;
  },
  thresholds: { failures15Minutes: number; failures24Hours: number; failures7Days: number },
) {
  const reason = candidate.signals[0];
  if (!reason || !candidate.triggeredRule) return reason ?? "Trigger details are unavailable for this legacy alert.";
  if (candidate.triggeredRule === "SUCCESS_AFTER_FAILURES") {
    const triggerTime = candidate.triggeredAt
      ? ` at ${formatDateTime(candidate.triggeredAt)}`
      : "; trigger time unavailable for this legacy alert";
    return `${reason.replace(/\.$/, "")}${triggerTime}.`;
  }
  const rule = {
    "15_MINUTES": { current: candidate.currentFailuresLast15Minutes, threshold: thresholds.failures15Minutes },
    "24_HOURS": { current: candidate.currentFailuresLast24Hours, threshold: thresholds.failures24Hours },
    "7_DAYS": { current: candidate.currentFailuresLast7Days, threshold: thresholds.failures7Days },
  }[candidate.triggeredRule];
  const triggerTime = candidate.triggeredAt
    ? ` at ${formatDateTime(candidate.triggeredAt)}`
    : "; trigger time unavailable for this legacy alert";
  const sentence = `${reason.replace(/\.$/, "")}${triggerTime}.`;
  return rule.current < rule.threshold ? `${sentence} Counts have since dropped.` : sentence;
}

function getSignalBadgeLabel(signal: string) {
  const thresholdMatch = signal.match(
    /^Exceeded (15-minute|24-hour|7-day) threshold \((\d+)\/(\d+), \+(\d+) points?\)\./i,
  );
  if (thresholdMatch) {
    const period = {
      "15-minute": "15 min",
      "24-hour": "24 hr",
      "7-day": "7 days",
    }[thresholdMatch[1].toLowerCase()];
    return `${period} · ${thresholdMatch[2]}/${thresholdMatch[3]} · +${thresholdMatch[4]}`;
  }

  const signalLabels: Array<[RegExp, string]> = [
    [/^Multiple failure thresholds exceeded \(\+(\d+) points?\)\./i, "Multiple thresholds"],
    [/^Successful login after \d+ failed attempts \(\+(\d+) points?\)\./i, "Login after fail"],
    [/^Account has Admin privileges \(\+(\d+) points?\)\./i, "Admin"],
    [/^Latest activity occurred outside configured business hours .*?, \+(\d+) points?\)\./i, "Off-hours"],
  ];
  for (const [pattern, label] of signalLabels) {
    const match = signal.match(pattern);
    if (match) return `${label} · +${match[1]}`;
  }

  if (/^Failure-threshold points were suppressed because the account is locked\./i.test(signal)) {
    return "Failures suppressed · locked";
  }
  return signal;
}

function AccountSummaryCell({
  candidate,
  rowBackgroundClass,
}: {
  candidate: UserAnomalyCandidate;
  rowBackgroundClass: "bg-accent" | "bg-background";
}) {
  const reviewDetails = candidate.reviewed
    ? [
      candidate.reviewedBy ? `Reviewed by ${candidate.reviewedBy}` : null,
      candidate.reviewedAt ? `Reviewed on ${formatDateTime(candidate.reviewedAt)}` : null,
      candidate.reviewOutcome
        ? `Outcome: ${candidate.reviewOutcome === "REAL_THREAT" ? "Real threat" : "False alarm"}`
        : null,
    ].filter(Boolean).join(" · ")
    : "";

  return (
    <TableCell
      className={`sticky left-0 z-20 w-[260px] min-w-[260px] max-w-[260px] overflow-hidden text-ellipsis whitespace-nowrap ${rowBackgroundClass} group-hover:bg-muted/50`}
      title={reviewDetails || undefined}
    >
      <div className="min-w-0">
        <div className="truncate whitespace-nowrap font-semibold leading-4">{candidate.fullName || candidate.email}</div>
        <div className="truncate whitespace-nowrap text-xs font-medium leading-4 text-foreground">{candidate.email}</div>
        <div
          className="truncate whitespace-nowrap text-[11px] leading-4 text-muted-foreground"
          title="Login-protection lockout events in the last 30 days."
        >
          Lockouts (30 days): {candidate.lockoutsLast30Days}
        </div>
      </div>
    </TableCell>
  );
}

function SignalEvaluationCell({
  candidate,
  thresholds,
}: {
  candidate: UserAnomalyCandidate;
  thresholds: { failures15Minutes: number; failures24Hours: number; failures7Days: number };
}) {
  const signals = candidate.signals.length
    ? candidate.signals
    : [getTriggerSignal(candidate, thresholds)];

  return (
    <TableCell className="min-w-[380px] overflow-hidden text-ellipsis whitespace-nowrap">
      <div className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden whitespace-nowrap">
          {signals.slice(0, 2).map((signal, index) => (
            <Tooltip key={`${index}-${signal}`}>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  className="inline-flex max-w-[170px] shrink-0 cursor-help items-center truncate rounded-md border border-border bg-muted px-2 py-1 text-[11px] font-medium text-foreground"
                >
                  {getSignalBadgeLabel(signal)}
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm text-sm">{signal}</TooltipContent>
            </Tooltip>
          ))}
          {signals.length > 2 && (
            <Tooltip>
              <TooltipTrigger asChild>
              <span
                tabIndex={0}
                  className="inline-flex shrink-0 cursor-help items-center rounded-md border border-border bg-muted px-2 py-1 text-[11px] font-medium text-foreground"
              >
                  +{signals.length - 2} more
              </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm space-y-1 text-sm">
                {signals.slice(2).map((signal, index) => <p key={`${index}-${signal}`}>{signal}</p>)}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
        <span className="w-12 shrink-0 whitespace-nowrap text-right text-xs font-semibold tabular-nums text-foreground">
          = {candidate.riskScore}
        </span>
      </div>
    </TableCell>
  );
}

function lockStatusLabel(status: string) {
  switch (status) {
    case "ADMIN": return "Locked by admin";
    case "TEMPORARY": return "Temporary login-protection lock";
    case "LOGIN_PROTECTION": return "Locked by login protection";
    case "LOCKED_UNKNOWN": return "Locked (source unknown)";
    default: return "Not locked";
  }
}

function localDateKey(value: string) {
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function activeFilterCount(filters: AnomalyFilterValues) {
  return Object.values(filters).filter((value) =>
    Array.isArray(value) ? value.length > 0 : Boolean(value && typeof value === "object"
      ? (value as { from?: string; to?: string }).from || (value as { from?: string; to?: string }).to
      : value),
  ).length;
}

function StatCard({
  label,
  value,
  note,
  icon: Icon,
  onClick,
  compact = false,
}: {
  label: string;
  value: number;
  note: string;
  icon: typeof Users;
  onClick?: () => void;
  compact?: boolean;
}) {
  return (
    <Card>
      <CardContent className="p-0">
        <div className={onClick ? "" : "flex items-center justify-between gap-3 p-4"}>
          {onClick && (
            <button
              type="button"
              className="flex w-full items-center justify-between gap-3 rounded-lg p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={onClick}
              aria-label={`Go to accounts to review (${value})`}
              title="Go to accounts to review"
            >
              <span className="min-w-0">
                <span className="block text-sm text-muted-foreground">{label}</span>
                <span className="mt-1 block text-2xl font-semibold tabular-nums">{value.toLocaleString("en-US")}</span>
                <span className="block text-xs text-muted-foreground">{note}</span>
              </span>
              <Icon className="size-5 shrink-0 text-destructive" aria-hidden="true" />
            </button>
          )}
          {!onClick && (
            <>
          <div className="min-w-0">
            <p className={compact ? "text-xs text-muted-foreground" : "text-sm text-muted-foreground"}>{label}</p>
            <p className={`${compact ? "mt-0.5 text-xl" : "mt-1 text-2xl"} font-semibold tabular-nums`}>
              {value.toLocaleString("en-US")}
            </p>
            <p className={`${compact ? "text-[11px] leading-4" : "text-xs"} text-muted-foreground`}>{note}</p>
          </div>
            <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" />
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function LockedAccountsCard({
  count,
  canOpen,
  onOpen,
}: {
  count: number;
  canOpen: boolean;
  onOpen: () => void;
}) {
  return (
    <Card>
      <CardContent className="p-0">
        <button
          type="button"
          className="w-full rounded-lg p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
          onClick={onOpen}
          disabled={!canOpen || count === 0}
          aria-label={`View ${count} currently locked accounts`}
          title={canOpen ? "View currently locked accounts" : "Account-level lock details require administrator access"}
        >
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block text-sm text-muted-foreground">Accounts currently locked</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums">{count.toLocaleString("en-US")}</span>
            </span>
            <LockKeyhole className="size-5 shrink-0 text-primary" aria-hidden="true" />
          </div>
          <span className="mt-2 flex items-center gap-3 rounded-md border bg-muted/40 px-2.5 py-1.5 text-xs">
            <span>Find accounts requiring Admin unlock</span>
          </span>
          <span className="mt-1 block text-[11px] text-muted-foreground">
            {canOpen ? "Select to search and filter the locked-account list." : "Account-level lock details require administrator access."}
          </span>
        </button>
      </CardContent>
    </Card>
  );
}
export default function UserAnomalyDetectionPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const targetAlertId = searchParams.get("alertId");
  const { activeRole, isPreviewMode } = usePermissions();
  const isAdmin = normalizeRole(activeRole) === "ADMIN" && !isPreviewMode;
  const [search, setSearch] = useState("");
  const [appliedFilters, setAppliedFilters] = useState<AnomalyFilterValues>({});
  const [draftFilters, setDraftFilters] = useState<AnomalyFilterValues>({});
  const [sortField, setSortField] = useState<SortField>("severity");
  const [sortDescending, setSortDescending] = useState(true);
  const [page, setPage] = useState(0);
  const [tablePages, setTablePages] = useState({ pending: 0, reviewed: 0 });
  const [reviewStatus, setReviewStatus] = useState<"pending" | "reviewed" | "session-device">("pending");
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [timelinePage, setTimelinePage] = useState(0);
  const [confirmation, setConfirmation] = useState<ConfirmationAction | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{ userId: number; email: string } | null>(null);
  const [reviewOutcome, setReviewOutcome] = useState<"REAL_THREAT" | "FALSE_ALARM">("REAL_THREAT");
  const [reviewNote, setReviewNote] = useState("");
  const [lockedAccountsOpen, setLockedAccountsOpen] = useState(false);
  const [lockedAccountsPage, setLockedAccountsPage] = useState(0);
  const [lockedAccountsFilter, setLockedAccountsFilter] = useState<LockedAccountsFilter>("ALL");
  const [lockedAccountsSearch, setLockedAccountsSearch] = useState("");

  const reportQuery = useQuery({
    queryKey: REPORT_QUERY_KEY,
    queryFn: userAnomalyDetectionApi.detect,
  });
  const report = reportQuery.data;
  const isSessionDeviceTab = reviewStatus === "session-device";
  const sessionPendingCountQuery = useQuery({
    queryKey: [...SESSION_EVENTS_QUERY_KEY, "pending-count", isAdmin],
    queryFn: () => isAdmin
      ? userAnomalyDetectionApi.getSessionSecurityEvents({ page: 0, size: 1, reviewed: false })
      : userAnomalyDetectionApi.getMyPendingSessionSecurityEvents(0, 1),
    enabled: Boolean(report),
  });
  const lockedAccountsQuery = useQuery({
    queryKey: [
      ...REPORT_QUERY_KEY,
      "locked-accounts",
      lockedAccountsPage,
      lockedAccountsFilter,
      lockedAccountsSearch,
    ],
    queryFn: () => userAnomalyDetectionApi.getLockedAccounts(
      lockedAccountsPage,
      LOCKED_ACCOUNTS_PAGE_SIZE,
      {
        requiresAdminUnlock: lockedAccountsFilter !== "ALL",
        loginProtectionRequiresAdminUnlock: lockedAccountsFilter === "FAILED_PASSWORD_ADMIN_UNLOCK",
        search: lockedAccountsSearch,
      },
    ),
    enabled: lockedAccountsOpen && isAdmin,
  });
  const filterTable = {
    schema: { fields: anomalyFilterFields },
    filters: draftFilters,
    setFilters: (next: AnomalyFilterValues | ((previous: AnomalyFilterValues) => AnomalyFilterValues)) => {
      setDraftFilters((previous) => typeof next === "function" ? next(previous) : next);
    },
    clearFilters: () => setDraftFilters({}),
  };

  const timelineQuery = useQuery({
    queryKey: [...REPORT_QUERY_KEY, "activity", selectedUserId, timelinePage],
    queryFn: () => userAnomalyDetectionApi.getActivity(selectedUserId!, timelinePage, 20),
    enabled: selectedUserId !== null,
  });

  const refreshReport = async () => {
    await analysisMutation.reset();
    await reportQuery.refetch();
  };

  const refreshAfterAction = async () => {
    analysisMutation.reset();
    await queryClient.invalidateQueries({ queryKey: REPORT_QUERY_KEY });
  };

  const analysisMutation = useMutation({
    mutationFn: userAnomalyDetectionApi.analyze,
    onSuccess: async (data) => {
      queryClient.setQueryData(REPORT_QUERY_KEY, data);
      toast.success("Summary generated.");
    },
    onError: () => toast.error("Could not generate the summary. Please try again."),
  });

  const reviewMutation = useMutation({
    mutationFn: (input: { userId: number; outcome: "REAL_THREAT" | "FALSE_ALARM"; note?: string }) =>
      userAnomalyDetectionApi.markReviewed(input.userId, input),
    onSuccess: async () => {
      toast.success("Alert marked as reviewed.");
      setReviewTarget(null);
      setReviewNote("");
      await refreshAfterAction();
    },
    onError: () => toast.error("Could not mark this alert as reviewed."),
  });

  const lockMutation = useMutation({
    mutationFn: userApi.lockUser,
    onSuccess: async () => {
      toast.success("Account locked.");
      setConfirmation(null);
      await refreshAfterAction();
    },
    onError: () => toast.error("Could not lock this account."),
  });

  const unlockMutation = useMutation({
    mutationFn: userApi.unlockUser,
    onSuccess: async () => {
      toast.success("Account unlocked.");
      setConfirmation(null);
      await refreshAfterAction();
    },
    onError: () => toast.error("Could not unlock this account."),
  });

  const resetMutation = useMutation({
    mutationFn: userApi.resetPassword,
    onSuccess: async () => {
      toast.success("Password reset. The user must change it at the next sign-in.");
      setConfirmation(null);
      await refreshAfterAction();
    },
    onError: () => toast.error("Could not reset this user's password. Check the account's date of birth and try again."),
  });

  const pendingAction = lockMutation.isPending || unlockMutation.isPending || resetMutation.isPending;
  const filteredCandidates = useMemo(() => {
    if (!report) return [];
    const term = search.trim().toLocaleLowerCase("en");
    return report.candidates.filter((candidate) => {
      const matchesSearch = !term
        || candidate.email.toLocaleLowerCase("en").includes(term)
        || candidate.fullName.toLocaleLowerCase("en").includes(term);
      const matchesSeverity = !appliedFilters.severity?.length
        || appliedFilters.severity.includes(candidate.severity);
      const matchesStatus = !appliedFilters.accountStatus?.length
        || appliedFilters.accountStatus.some((status) => status === "LOGIN_PROTECTION"
          ? candidate.accountLockStatus === "LOGIN_PROTECTION"
          : status === String(candidate.accountLocked));
      const matchesRule = !appliedFilters.triggeredRule?.length
        || (candidate.triggeredRule !== null && appliedFilters.triggeredRule.includes(candidate.triggeredRule));
      const activityDate = localDateKey(candidate.lastActivityAt);
      const matchesDate = (!appliedFilters.lastActivity?.from || activityDate >= appliedFilters.lastActivity.from)
        && (!appliedFilters.lastActivity?.to || activityDate <= appliedFilters.lastActivity.to);
      return matchesSearch && matchesSeverity && matchesStatus && matchesRule && matchesDate;
    });
  }, [report, search, appliedFilters]);
  const pendingCandidates = filteredCandidates.filter((candidate) => !candidate.reviewed);
  const reviewedCandidates = filteredCandidates.filter((candidate) => candidate.reviewed);
  const totalPendingCandidates = report?.candidates.filter((candidate) => !candidate.reviewed).length ?? 0;
  const totalReviewedCandidates = report?.candidates.filter((candidate) => candidate.reviewed).length ?? 0;
  const hasActiveFilters = activeFilterCount(appliedFilters) > 0;
  const hasActiveSearch = search.trim().length > 0;
  const clearAllFilters = () => {
    setAppliedFilters({});
    setDraftFilters({});
    setSearch("");
    setPage(0);
    setTablePages({ pending: 0, reviewed: 0 });
  };
  useEffect(() => {
    if (!report || !targetAlertId) return;
    const target = report.candidates.find((candidate) => String(candidate.alertId) === targetAlertId);
    if (!target) return;
    const frame = window.requestAnimationFrame(() => {
      setReviewStatus(target.reviewed ? "reviewed" : "pending");
    });
    return () => window.cancelAnimationFrame(frame);
  }, [report, targetAlertId]);

  useEffect(() => {
    if (!targetAlertId) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`anomaly-alert-${targetAlertId}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [report, reviewStatus, targetAlertId]);
  const pageCount = Math.ceil(pendingCandidates.length / PAGE_SIZE);
  const effectivePage = Math.min(page, Math.max(pageCount - 1, 0));
  const pageCandidates = [...pendingCandidates]
    .sort((left, right) => {
      const severityRank = (severity: string) => severity === "HIGH" ? 3 : severity === "MEDIUM" ? 2 : 1;
      const comparison = sortField === "severity"
        ? severityRank(left.severity) - severityRank(right.severity)
        : new Date(left.lastActivityAt).getTime() - new Date(right.lastActivityAt).getTime();
      return comparison * (sortDescending ? -1 : 1);
    })
    .slice(effectivePage * PAGE_SIZE, (effectivePage + 1) * PAGE_SIZE);
  const selectedCandidate = report?.candidates.find((candidate) => candidate.userId === selectedUserId);
  const confirmationTitle = confirmation?.type === "lock"
    ? "Lock account?"
    : confirmation?.type === "unlock"
      ? "Unlock account?"
      : "Reset password?";

  const toggleSort = (field: SortField) => {
    setPage(0);
    setTablePages({ pending: 0, reviewed: 0 });
    if (sortField === field) {
      setSortDescending((current) => !current);
    } else {
      setSortField(field);
      setSortDescending(true);
    }
  };

  const confirmAction = () => {
    if (!confirmation) return;
    if (confirmation.type === "lock") {
      lockMutation.mutate(confirmation.userId);
    } else if (confirmation.type === "unlock") {
      unlockMutation.mutate(confirmation.userId);
    } else {
      resetMutation.mutate(confirmation.userId);
    }
  };

  const renderCandidateTable = (
    candidates: typeof filteredCandidates,
    tableKey: "pending" | "reviewed",
    title: string,
  ) => {
    if (!report) return null;

    const severityRank = (severity: string) => severity === "HIGH" ? 3 : severity === "MEDIUM" ? 2 : 1;
    const sortedCandidates = [...candidates].sort((left, right) => {
      const comparison = sortField === "severity"
        ? severityRank(left.severity) - severityRank(right.severity)
        : new Date(left.lastActivityAt).getTime() - new Date(right.lastActivityAt).getTime();
      return comparison * (sortDescending ? -1 : 1);
    });
    const pageCount = Math.ceil(sortedCandidates.length / PAGE_SIZE);
    const effectivePage = Math.min(tablePages[tableKey], Math.max(pageCount - 1, 0));
    const pageCandidates = sortedCandidates.slice(effectivePage * PAGE_SIZE, (effectivePage + 1) * PAGE_SIZE);
    const emptyMessage = sortedCandidates.length
      ? "No accounts on this page."
      : (hasActiveFilters || hasActiveSearch)
        ? "No accounts match the current filters."
        : report.candidates.length === 0
          ? "No suspicious accounts found."
          : tableKey === "pending"
            ? "No accounts require review."
            : "No reviewed accounts found.";

    return (
      <Card id={tableKey === "pending" ? "pending-review-table" : "reviewed-accounts-table"} key={tableKey}>
        <CardHeader>
          <CardTitle className="text-lg">
            {title} <span className="text-sm font-normal text-muted-foreground">({sortedCandidates.length})</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {pageCandidates.length === 0 ? (
            <div className="rounded-md border border-dashed px-4 py-8 text-center">
              <p className="text-sm text-muted-foreground">{emptyMessage}</p>
              <p className="mt-2 text-xs text-muted-foreground">
                Checked the last {report.lookbackDays} days. Last scan: {formatDateTime(report.analyzedAt)}.
              </p>
              {(hasActiveFilters || hasActiveSearch) && (
                <Button type="button" variant="link" className="mt-2 h-auto p-0" onClick={clearAllFilters}>
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <>
              <Table className={ANOMALY_TABLE_CLASS}>
                  <TableHeader className={ANOMALY_HEADER_CLASS}>
                    <TableRow>
                      <TableHead className="sticky left-0 z-30 w-[260px] min-w-[260px] max-w-[260px] bg-background">
                        Account
                      </TableHead>
                      <TableHead className="w-[190px] min-w-[190px] max-w-[190px]">Account status</TableHead>
                      <TableHead className="w-[100px] min-w-[100px] max-w-[100px]">
                        <button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort("severity")}>
                          Severity
                          {sortField === "severity" ? (sortDescending ? <ChevronDown className="size-3" /> : <ChevronUp className="size-3" />) : null}
                          <span className="sr-only">Sort by severity</span>
                        </button>
                      </TableHead>
                      <TableHead className="w-[190px] min-w-[190px] max-w-[190px]">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button type="button" className="whitespace-nowrap underline decoration-dotted underline-offset-4">
                              Failed attempts (15 min / 24 h / 7 days)
                            </button>
                          </TooltipTrigger>
                          <TooltipContent className="max-w-sm">
                            Stored maximum failure counts from alert snapshots, in 15-minute / 24-hour / 7-day order. Thresholds:{" "}
                            {report.thresholds.failures15Minutes} / {report.thresholds.failures24Hours} / {report.thresholds.failures7Days}.
                          </TooltipContent>
                        </Tooltip>
                      </TableHead>
                      <TableHead className="w-[130px] min-w-[130px] max-w-[130px]">
                        <button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort("lastActivity")}>
                          Last activity
                          {sortField === "lastActivity" ? (sortDescending ? <ChevronDown className="size-3" /> : <ChevronUp className="size-3" />) : null}
                          <span className="sr-only">Sort by last activity</span>
                        </button>
                      </TableHead>
                      <TableHead className="min-w-[380px]">Signals</TableHead>
                      <TableHead
                        className="sticky right-0 z-30 w-[160px] min-w-[160px] max-w-[160px] border-l border-border/70 bg-background text-center shadow-[-8px_0_10px_-10px_rgba(0,0,0,0.45)]"
                      >
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageCandidates.map((candidate, rowIndex) => (
                      <TableRow
                        key={candidate.userId}
                        id={`anomaly-alert-${candidate.alertId}`}
                        className={`${ANOMALY_ROW_CLASS} ${String(candidate.alertId) === targetAlertId ? "outline outline-2 outline-primary" : ""}`}
                      >
                        <AccountSummaryCell
                          candidate={candidate}
                          rowBackgroundClass={rowIndex % 2 === 0 ? "bg-accent" : "bg-background"}
                        />
                        <TableCell className="overflow-hidden text-ellipsis whitespace-nowrap">
                          <span
                            role="status"
                            aria-label={lockStatusLabel(candidate.accountLockStatus)}
                            className="inline-flex max-w-full items-center gap-1.5 truncate whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
                          >
                            {candidate.accountLocked ? <LockKeyhole className="size-3.5" /> : <UnlockKeyhole className="size-3.5" />}
                            {lockStatusLabel(candidate.accountLockStatus)}
                          </span>
                        </TableCell>
                        <TableCell className="w-[100px] max-w-[100px] overflow-hidden text-ellipsis whitespace-nowrap">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span className={candidate.severity === "HIGH"
                                ? "inline-flex rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"
                                : candidate.severity === "MEDIUM"
                                  ? "inline-flex rounded-full bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-800 dark:text-amber-300"
                                  : "inline-flex rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground"}>
                                {candidate.severity === "HIGH" ? "High" : candidate.severity === "MEDIUM" ? "Medium" : "Low"}
                              </span>
                            </TooltipTrigger>
                            <TooltipContent>
                              {`Risk score ${candidate.riskScore}. Peak severity retained from the alert's highest trigger (${candidate.triggeredRule ?? "unknown rule"}).`}
                            </TooltipContent>
                          </Tooltip>
                        </TableCell>
                        <TableCell className="w-[190px] min-w-[190px] max-w-[190px] overflow-hidden text-ellipsis whitespace-nowrap">
                          <FailedAttemptCounts candidate={candidate} thresholds={report.thresholds} />
                        </TableCell>
                        <TableCell className="w-[130px] min-w-[130px] max-w-[130px] overflow-hidden text-ellipsis whitespace-nowrap text-xs" title={formatRelativeTime(candidate.lastActivityAt)}>
                          {formatDateTime(candidate.lastActivityAt)}
                          <span className="sr-only"> ({formatRelativeTime(candidate.lastActivityAt)})</span>
                        </TableCell>
                        <SignalEvaluationCell candidate={candidate} thresholds={report.thresholds} />
                        <TableCell
                          className={`sticky right-0 z-20 w-[160px] min-w-[160px] max-w-[160px] overflow-hidden border-l border-border/70 ${rowIndex % 2 === 0 ? "bg-accent" : "bg-background"} group-hover:bg-muted shadow-[-8px_0_10px_-10px_rgba(0,0,0,0.35)]`}
                        >
                          <div className="flex items-center justify-center gap-2 whitespace-nowrap">
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="size-7 shrink-0"
                              aria-label={`View login details for ${candidate.email}`}
                              title="View details"
                              onClick={() => {
                                setTimelinePage(0);
                                setSelectedUserId(candidate.userId);
                              }}
                            >
                              <Eye className="size-4" />
                            </Button>
                            {isAdmin && (
                              <>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="size-7 shrink-0"
                                  aria-label={`Mark ${candidate.email} as reviewed`}
                                  title={candidate.reviewed ? `Reviewed by ${candidate.reviewedBy ?? "administrator"}` : "Mark as reviewed"}
                                  disabled={candidate.reviewed || reviewMutation.isPending}
                                  onClick={() => {
                                    setReviewTarget({ userId: candidate.userId, email: candidate.email });
                                    setReviewOutcome("REAL_THREAT");
                                    setReviewNote("");
                                  }}
                                >
                                  <Check className="size-4" />
                                </Button>
                                {candidate.accountLocked ? (
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="size-7 shrink-0"
                                    aria-label={`Unlock account ${candidate.email}`}
                                    title="Unlock account"
                                    disabled={unlockMutation.isPending}
                                    onClick={() => setConfirmation({ type: "unlock", userId: candidate.userId, email: candidate.email })}
                                  >
                                    <UnlockKeyhole className="size-4" />
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="size-7 shrink-0"
                                    aria-label={`Lock account ${candidate.email}`}
                                    title="Lock account"
                                    disabled={lockMutation.isPending}
                                    onClick={() => setConfirmation({ type: "lock", userId: candidate.userId, email: candidate.email })}
                                  >
                                    <LockKeyhole className="size-4" />
                                  </Button>
                                )}
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  aria-label={`Force password reset for ${candidate.email}`}
                                  title={candidate.canResetPassword ? "Force password reset" : "A date of birth is required to reset this account's password"}
                                  disabled={!candidate.canResetPassword || resetMutation.isPending}
                                  onClick={() => setConfirmation({ type: "reset", userId: candidate.userId, email: candidate.email })}
                                >
                                  <KeyRound className="size-4" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>
                  Showing {effectivePage * PAGE_SIZE + 1}-{Math.min((effectivePage + 1) * PAGE_SIZE, sortedCandidates.length)} of {sortedCandidates.length}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Previous page in ${title}`}
                    disabled={effectivePage === 0}
                    onClick={() => setTablePages((current) => ({ ...current, [tableKey]: Math.max(0, effectivePage - 1) }))}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <span>Page {effectivePage + 1} of {Math.max(pageCount, 1)}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={`Next page in ${title}`}
                    disabled={effectivePage + 1 >= pageCount}
                    onClick={() => setTablePages((current) => ({ ...current, [tableKey]: Math.min(pageCount - 1, effectivePage + 1) }))}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <MainLayout pathName={{ users: "RBAC Management", "ai-abnormal-user-detection": "Abnormal Account Activity" }}>
      <div className="space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-primary">RBAC MANAGEMENT</p>
            <h1 className="text-3xl font-bold">Abnormal Account Activity</h1>
            {isSessionDeviceTab ? (
              <div className="mt-1 max-w-6xl space-y-0.5 text-sm text-muted-foreground">
                <p>Session and device events cover refresh-token reuse and sensitive actions from untrusted devices.</p>
                <p>These server-side rules are separate from login-failure thresholds and never lock accounts automatically.</p>
              </div>
            ) : (
              <div className="mt-1 max-w-6xl space-y-0.5 text-sm text-muted-foreground">
                <p>Rule-based login alerts cover the last {report?.lookbackDays ?? 30} days and never lock accounts automatically.</p>
                <p>Failure-window thresholds and successful sign-ins after repeated failures determine candidate alerts.</p>
              </div>
            )}
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
            {report && (
              <span className="mr-1 text-xs text-muted-foreground" aria-live="polite">
                Last updated: {formatDateTime(report.analyzedAt)}
              </span>
            )}
            <Button variant="outline" onClick={refreshReport} disabled={reportQuery.isFetching}>
              <RefreshCw className={`size-4 ${reportQuery.isFetching ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  className="inline-flex"
                  tabIndex={!report || report.candidates.length === 0 ? 0 : -1}
                  aria-label={!report || report.candidates.length === 0
                    ? "Generate AI summary is unavailable because there are no alerts to summarize"
                    : undefined}
                >
                  <Button
                    onClick={() => analysisMutation.mutate()}
                    disabled={analysisMutation.isPending || !report || report.candidates.length === 0}
                  >
                    {analysisMutation.isPending
                      ? <LoaderCircle className="size-4 animate-spin" />
                      : <Sparkles className="size-4" />}
                    {analysisMutation.isPending ? "Generating summary..." : "Generate AI summary"}
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {!report
                  ? "Load the report before generating a summary."
                  : report.candidates.length === 0
                    ? "There are no login alerts to summarize."
                    : "Summarize aggregate login-alert counts."}
              </TooltipContent>
            </Tooltip>
          </div>
        </header>

        {reportQuery.isPending && <p className="text-sm text-muted-foreground">Loading login activity...</p>}
        {reportQuery.isError && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 p-4 text-sm text-destructive">
            <span>Could not load the report. Check USER_READ permission and try again.</span>
            <Button type="button" variant="outline" onClick={() => reportQuery.refetch()} disabled={reportQuery.isFetching}>
              {reportQuery.isFetching && <LoaderCircle className="size-4 animate-spin" />}
              Retry
            </Button>
          </div>
        )}

        {report && (
          <>
            <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="Detection overview">
              <StatCard
                label="Total lockouts (30 days)"
                value={report.totalLockoutsLast30Days}
                note="Login protection lockouts"
                icon={Users}
              />
              <LockedAccountsCard
                count={report.currentlyLockedAccounts}
                canOpen={isAdmin}
                onOpen={() => {
                  setLockedAccountsPage(0);
                  setLockedAccountsOpen(true);
                }}
              />
              <StatCard
                label="Accounts to review"
                value={report.candidates.filter((candidate) => !candidate.reviewed).length}
                note="Alerts not yet reviewed"
                icon={ShieldAlert}
                onClick={() => {
                  setReviewStatus("pending");
                  document.getElementById("account-review-tabs")?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  });
                }}
              />
              <StatCard
                label="Reviewed (30 days)"
                value={report.reviewStats.realThreatLast30Days + report.reviewStats.falseAlarmLast30Days}
                note={`${report.reviewStats.realThreatLast30Days} real threats · ${report.reviewStats.falseAlarmLast30Days} false alarms`}
                icon={ShieldAlert}
                compact
              />
            </section>

            {report.aiAnalysis && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Sparkles className="size-4" />
                    Aggregate login summary
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p>{report.aiAnalysis.summary}</p>
                  {!!report.aiAnalysis.highlights.length && (
                    <div>
                      <h2 className="mb-2 font-medium">Highlights</h2>
                      <ul className="list-disc space-y-1 pl-5 text-sm">
                        {report.aiAnalysis.highlights.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
                      </ul>
                    </div>
                  )}
                  {!!report.aiAnalysis.recommendations.length && (
                    <div>
                      <h2 className="mb-2 font-medium">Recommendations</h2>
                      <ul className="list-disc space-y-1 pl-5 text-sm">
                        {report.aiAnalysis.recommendations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
                      </ul>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground">
                    This summary uses aggregate counts only. Detection and severity are rule-based; account names, email addresses, IP addresses, and device details are not sent.
                  </p>
                </CardContent>
              </Card>
            )}

            <div id="account-review-tabs" className="space-y-4">
              {!isSessionDeviceTab && <div className="flex w-full flex-wrap items-center gap-2">
                <FilterPopover
                  table={filterTable}
                  hasFilters
                  activeFilterCount={activeFilterCount(draftFilters)}
                  onApply={() => {
                    setAppliedFilters(draftFilters);
                    setPage(0);
                    setTablePages({ pending: 0, reviewed: 0 });
                  }}
                  onClear={clearAllFilters}
                />
                <SearchInput
                  search={search}
                  onSearchChange={(value) => {
                    setSearch(value);
                    setPage(0);
                    setTablePages({ pending: 0, reviewed: 0 });
                  }}
                  compact
                  placeholder="Search name or email"
                  ariaLabel="Search name or email"
                />
              </div>}
              <Tabs
                value={reviewStatus}
                onValueChange={(value) => {
                  if (value === "pending" || value === "reviewed" || value === "session-device") {
                    setReviewStatus(value);
                  }
                }}
              >
                <TabsList className="grid h-auto w-full max-w-xl grid-cols-3" aria-label="Anomaly report sections">
                  <TabsTrigger value="pending">
                    To review <span className="ml-1 tabular-nums">({totalPendingCandidates})</span>
                  </TabsTrigger>
                  <TabsTrigger value="reviewed">
                    Reviewed <span className="ml-1 tabular-nums">({totalReviewedCandidates})</span>
                  </TabsTrigger>
                  <TabsTrigger value="session-device">
                    Session &amp; Device
                    <span className="ml-1 tabular-nums">
                      ({sessionPendingCountQuery.isPending
                        ? "…"
                        : sessionPendingCountQuery.isError
                          ? "—"
                          : sessionPendingCountQuery.data?.totalElements ?? 0})
                    </span>
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="pending">
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1">
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <AlertTriangle className="size-4 text-amber-500" />
                      Accounts to review
                    </CardTitle>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {pendingCandidates.length === 0 ? (
                  <div className="rounded-md border border-dashed px-4 py-8 text-center">
                    <p className="text-sm text-muted-foreground">
                      {(hasActiveFilters || hasActiveSearch)
                        ? "No accounts match the current filters."
                        : report.candidates.length === 0
                          ? "No suspicious accounts found."
                          : "No accounts require review."}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Checked the last {report.lookbackDays} days. Last scan: {formatDateTime(report.analyzedAt)}.
                    </p>
                    {(hasActiveFilters || hasActiveSearch) && (
                      <Button type="button" variant="link" className="mt-2 h-auto p-0" onClick={clearAllFilters}>
                        Clear filters
                      </Button>
                    )}
                  </div>
                ) : (
                  <>
                    <Table className={ANOMALY_TABLE_CLASS}>
                        <TableHeader className={ANOMALY_HEADER_CLASS}>
                          <TableRow>
                            <TableHead className="sticky left-0 z-30 w-[260px] min-w-[260px] max-w-[260px] bg-background">
                              Account
                            </TableHead>
                            <TableHead className="w-[190px] min-w-[190px] max-w-[190px]">Account status</TableHead>
                            <TableHead className="w-[100px] min-w-[100px] max-w-[100px]">
                              <button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort("severity")}>
                                Severity
                                {sortField === "severity" ? (sortDescending ? <ChevronDown className="size-3" /> : <ChevronUp className="size-3" />) : null}
                                <span className="sr-only">Sort by severity</span>
                              </button>
                            </TableHead>
                            <TableHead className="w-[190px] min-w-[190px] max-w-[190px]">
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button type="button" className="whitespace-nowrap underline decoration-dotted underline-offset-4">
                                    Failed attempts (15 min / 24 h / 7 days)
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-sm">
                                  Stored maximum failure counts from alert snapshots, in 15-minute / 24-hour / 7-day order. Thresholds:{" "}
                                  {report.thresholds.failures15Minutes} / {report.thresholds.failures24Hours} / {report.thresholds.failures7Days}.
                                </TooltipContent>
                              </Tooltip>
                            </TableHead>
                            <TableHead className="w-[130px] min-w-[130px] max-w-[130px]">
                              <button type="button" className="inline-flex items-center gap-1" onClick={() => toggleSort("lastActivity")}>
                                Last activity
                                {sortField === "lastActivity" ? (sortDescending ? <ChevronDown className="size-3" /> : <ChevronUp className="size-3" />) : null}
                                <span className="sr-only">Sort by last activity</span>
                              </button>
                            </TableHead>
                            <TableHead className="min-w-[380px]">Signals</TableHead>
                            <TableHead
                              className="sticky right-0 z-30 w-[160px] min-w-[160px] max-w-[160px] border-l border-border/70 bg-background text-center shadow-[-8px_0_10px_-10px_rgba(0,0,0,0.45)]"
                            >
                              Actions
                            </TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {pageCandidates.map((candidate, rowIndex) => (
                            <TableRow
                              key={candidate.userId}
                              id={`anomaly-alert-${candidate.alertId}`}
                              className={`${ANOMALY_ROW_CLASS} ${String(candidate.alertId) === targetAlertId ? "outline outline-2 outline-primary" : ""}`}
                            >
                              <AccountSummaryCell
                                candidate={candidate}
                                rowBackgroundClass={rowIndex % 2 === 0 ? "bg-accent" : "bg-background"}
                              />
                              <TableCell className="overflow-hidden text-ellipsis whitespace-nowrap">
                                <span
                                  role="status"
                                  aria-label={lockStatusLabel(candidate.accountLockStatus)}
                                  className="inline-flex max-w-full items-center gap-1.5 truncate whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-foreground"
                                >
                                  {candidate.accountLocked ? <LockKeyhole className="size-3.5" /> : <UnlockKeyhole className="size-3.5" />}
                                  {lockStatusLabel(candidate.accountLockStatus)}
                                </span>
                              </TableCell>
                              <TableCell className="w-[100px] max-w-[100px] overflow-hidden text-ellipsis whitespace-nowrap">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className={candidate.severity === "HIGH"
                                      ? "inline-flex rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"
                                      : candidate.severity === "MEDIUM"
                                        ? "inline-flex rounded-full bg-amber-500/10 px-2 py-1 text-xs font-medium text-amber-800 dark:text-amber-300"
                                        : "inline-flex rounded-full bg-muted px-2 py-1 text-xs font-medium text-muted-foreground"}>
                                      {candidate.severity === "HIGH" ? "High" : candidate.severity === "MEDIUM" ? "Medium" : "Low"}
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {`Risk score ${candidate.riskScore}. Peak severity retained from the alert's highest trigger (${candidate.triggeredRule ?? "unknown rule"}).`}
                                  </TooltipContent>
                                </Tooltip>
                              </TableCell>
                              <TableCell className="w-[190px] min-w-[190px] max-w-[190px] overflow-hidden text-ellipsis whitespace-nowrap">
                                <FailedAttemptCounts candidate={candidate} thresholds={report.thresholds} />
                              </TableCell>
                              <TableCell className="w-[130px] min-w-[130px] max-w-[130px] overflow-hidden text-ellipsis whitespace-nowrap text-xs" title={formatRelativeTime(candidate.lastActivityAt)}>
                                {formatDateTime(candidate.lastActivityAt)}
                                <span className="sr-only"> ({formatRelativeTime(candidate.lastActivityAt)})</span>
                              </TableCell>
                              <SignalEvaluationCell candidate={candidate} thresholds={report.thresholds} />
                              <TableCell
                                className={`sticky right-0 z-20 w-[160px] min-w-[160px] max-w-[160px] overflow-hidden border-l border-border/70 ${rowIndex % 2 === 0 ? "bg-accent" : "bg-background"} group-hover:bg-muted shadow-[-8px_0_10px_-10px_rgba(0,0,0,0.35)]`}
                              >
                                <div className="flex items-center justify-center gap-2 whitespace-nowrap">
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    className="size-7 shrink-0"
                                    aria-label={`View login details for ${candidate.email}`}
                                    title="View details"
                                    onClick={() => {
                                      setTimelinePage(0);
                                      setSelectedUserId(candidate.userId);
                                    }}
                                  >
                                    <Eye className="size-4" />
                                  </Button>
                                  {isAdmin && (
                                    <>
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        className="size-7 shrink-0"
                                        aria-label={`Mark ${candidate.email} as reviewed`}
                                        title={candidate.reviewed ? `Reviewed by ${candidate.reviewedBy ?? "administrator"}` : "Mark as reviewed"}
                                        disabled={candidate.reviewed || reviewMutation.isPending}
                                        onClick={() => {
                                          setReviewTarget({ userId: candidate.userId, email: candidate.email });
                                          setReviewOutcome("REAL_THREAT");
                                          setReviewNote("");
                                        }}
                                      >
                                        <Check className="size-4" />
                                      </Button>
                                      {candidate.accountLocked ? (
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          className="size-7 shrink-0"
                                          aria-label={`Unlock account ${candidate.email}`}
                                          title="Unlock account"
                                          disabled={unlockMutation.isPending}
                                          onClick={() => setConfirmation({ type: "unlock", userId: candidate.userId, email: candidate.email })}
                                        >
                                          <UnlockKeyhole className="size-4" />
                                        </Button>
                                      ) : (
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          className="size-7 shrink-0"
                                          aria-label={`Lock account ${candidate.email}`}
                                          title="Lock account"
                                          disabled={lockMutation.isPending}
                                          onClick={() => setConfirmation({ type: "lock", userId: candidate.userId, email: candidate.email })}
                                        >
                                          <LockKeyhole className="size-4" />
                                        </Button>
                                      )}
                                      <Button
                                        type="button"
                                        size="icon"
                                        variant="ghost"
                                        aria-label={`Force password reset for ${candidate.email}`}
                                        title={candidate.canResetPassword ? "Force password reset" : "A date of birth is required to reset this account's password"}
                                        disabled={!candidate.canResetPassword || resetMutation.isPending}
                                        onClick={() => setConfirmation({ type: "reset", userId: candidate.userId, email: candidate.email })}
                                      >
                                        <KeyRound className="size-4" />
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                    </Table>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
                      <span>
                        Showing {effectivePage * PAGE_SIZE + 1}-{Math.min((effectivePage + 1) * PAGE_SIZE, pendingCandidates.length)} of {pendingCandidates.length}
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Previous page"
                          disabled={effectivePage === 0}
                          onClick={() => setPage(Math.max(0, effectivePage - 1))}
                        >
                          <ChevronLeft className="size-4" />
                        </Button>
                        <span>Page {effectivePage + 1} of {Math.max(pageCount, 1)}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label="Next page"
                          disabled={effectivePage + 1 >= pageCount}
                          onClick={() => setPage(Math.min(pageCount - 1, effectivePage + 1))}
                        >
                          <ChevronRight className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
                </TabsContent>
                <TabsContent value="reviewed">
                  {renderCandidateTable(reviewedCandidates, "reviewed", "Reviewed accounts")}
                </TabsContent>
                <TabsContent value="session-device">
                  <SessionDeviceAnomalyTab isAdmin={isAdmin} />
                </TabsContent>
              </Tabs>
            </div>
          </>
        )}
      </div>

      <Dialog
        open={lockedAccountsOpen && isAdmin}
        onOpenChange={(open) => {
          setLockedAccountsOpen(open);
          if (!open) setLockedAccountsPage(0);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Currently locked accounts</DialogTitle>
            <DialogDescription>
              Search by name or email and filter accounts that need an administrator to unlock them.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_15rem]">
            <Input
              aria-label="Search locked accounts by name or email"
              placeholder="Search name or email"
              value={lockedAccountsSearch}
              onChange={(event) => {
                setLockedAccountsSearch(event.target.value);
                setLockedAccountsPage(0);
              }}
            />
            <select
              aria-label="Filter locked accounts"
              className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={lockedAccountsFilter}
              onChange={(event) => {
                const value = event.target.value;
                if (value === "ALL" || value === "ADMIN_REQUIRED" || value === "FAILED_PASSWORD_ADMIN_UNLOCK") {
                  setLockedAccountsFilter(value);
                }
                setLockedAccountsPage(0);
              }}
            >
              <option value="ALL">All locked accounts</option>
              <option value="ADMIN_REQUIRED">Requires Admin unlock</option>
              <option value="FAILED_PASSWORD_ADMIN_UNLOCK">
                Login protection after repeated failed passwords (Admin unlock)
              </option>
            </select>
          </div>
          {lockedAccountsQuery.isPending ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading locked accounts...
            </div>
          ) : lockedAccountsQuery.isError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 py-6 text-sm text-destructive">
              <span>Could not load locked accounts.</span>
              <Button type="button" variant="outline" onClick={() => lockedAccountsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : lockedAccountsQuery.data?.content.length ? (
            <>
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Account</TableHead>
                      <TableHead>Lock status and unlock</TableHead>
                      <TableHead className="w-[96px] text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lockedAccountsQuery.data.content.map((account) => (
                      <TableRow key={account.userId}>
                        <TableCell>
                          <div className="font-medium">{account.fullName || account.email}</div>
                          <div className="text-xs text-muted-foreground">{account.email}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{lockStatusLabel(account.lockStatus)}</div>
                          <div className="text-xs text-muted-foreground">
                            {account.requiresAdminUnlock
                              ? "Requires Admin to unlock"
                              : account.lockedUntil
                                ? `Automatically unlocks ${formatDateTime(account.lockedUntil)}`
                                : "Unlocks automatically"}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-label={`Unlock account ${account.email}`}
                            disabled={unlockMutation.isPending}
                            onClick={() => setConfirmation({ type: "unlock", userId: account.userId, email: account.email })}
                          >
                            <UnlockKeyhole className="mr-1.5 size-3.5" />
                            Unlock
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>{lockedAccountsQuery.data.totalElements} locked accounts</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Previous locked accounts page"
                    disabled={lockedAccountsQuery.data.number === 0}
                    onClick={() => setLockedAccountsPage((page) => Math.max(0, page - 1))}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <span>
                    Page {lockedAccountsQuery.data.number + 1} of {Math.max(lockedAccountsQuery.data.totalPages, 1)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Next locked accounts page"
                    disabled={lockedAccountsQuery.data.number + 1 >= lockedAccountsQuery.data.totalPages}
                    onClick={() => setLockedAccountsPage((page) => page + 1)}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
              No locked accounts match this search and filter.
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={selectedUserId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedUserId(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Login activity details</DialogTitle>
            <DialogDescription>
              Login events recorded for {selectedCandidate?.email ?? "this account"} during the last {report?.lookbackDays ?? 30} days.
            </DialogDescription>
          </DialogHeader>
          {selectedCandidate && (
            <div className="space-y-3 rounded-md border bg-muted/30 p-3">
              <div>
                <p className="text-sm font-medium">Current failed attempts (15 min / 24 h / 7 days)</p>
                <p className="mt-1 tabular-nums text-sm text-muted-foreground">
                  {selectedCandidate.currentFailuresLast15Minutes} / {selectedCandidate.currentFailuresLast24Hours} / {selectedCandidate.currentFailuresLast7Days}
                </p>
              </div>
              <div>
                <p className="text-sm font-medium">Why was this flagged?</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Risk score: {selectedCandidate.riskScore}. Peak severity: {selectedCandidate.severity}.
                </p>
                {selectedCandidate.reviewed && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Reviewed by {selectedCandidate.reviewedBy ?? "administrator"}
                    {selectedCandidate.reviewedAt ? ` on ${formatDateTime(selectedCandidate.reviewedAt)}` : ""}
                  </p>
                )}
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {(selectedCandidate.signals.length
                    ? selectedCandidate.signals
                    : [getTriggerSignal(selectedCandidate, report!.thresholds)]
                  ).map((signal) => <li key={signal}>{signal}</li>)}
                </ul>
              </div>
              {selectedCandidate.reviewOutcome && (
                <div>
                  <p className="text-sm font-medium">
                    Review result: {selectedCandidate.reviewOutcome === "REAL_THREAT" ? "Real threat" : "False alarm"}
                  </p>
                  {selectedCandidate.reviewNote && (
                    <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{selectedCandidate.reviewNote}</p>
                  )}
                </div>
              )}
            </div>
          )}
          {timelineQuery.isPending ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading activity...
            </div>
          ) : timelineQuery.isError ? (
            <p role="alert" className="py-6 text-sm text-destructive">Could not load login activity. Please try again.</p>
          ) : timelineQuery.data?.events.length ? (
            <>
              <div className="divide-y rounded-md border">
                {timelineQuery.data.events.map((event) => (
                  <div key={event.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <time dateTime={event.occurredAt}>{formatDateTime(event.occurredAt)}</time>
                    <span className={event.outcome === "FAILURE"
                      ? "rounded-full bg-destructive/10 px-2 py-1 text-xs font-medium text-destructive"
                      : "rounded-full bg-emerald-500/10 px-2 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-300"}>
                      {event.outcome === "FAILURE" ? "Failed sign-in" : "Successful sign-in"}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>{timelineQuery.data.totalEvents} events</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Previous activity page"
                    disabled={timelinePage === 0}
                    onClick={() => setTimelinePage((current) => Math.max(0, current - 1))}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <span>Page {timelinePage + 1} of {Math.max(timelineQuery.data.totalPages, 1)}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Next activity page"
                    disabled={timelinePage + 1 >= timelineQuery.data.totalPages}
                    onClick={() => setTimelinePage((current) => current + 1)}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No login events found in the last {report?.lookbackDays ?? 30} days.
            </p>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={reviewTarget !== null}
        onOpenChange={(open) => {
          if (!open && !reviewMutation.isPending) setReviewTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Review anomaly alert</DialogTitle>
            <DialogDescription>
              Record the review result for {reviewTarget?.email ?? "this account"}. This does not change detection thresholds.
            </DialogDescription>
          </DialogHeader>
          <label className="space-y-1 text-sm font-medium">
            Review result
            <select
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={reviewOutcome}
              onChange={(event) => setReviewOutcome(event.target.value as "REAL_THREAT" | "FALSE_ALARM")}
            >
              <option value="REAL_THREAT">Real threat</option>
              <option value="FALSE_ALARM">False alarm</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            Note (optional)
            <textarea
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal"
              maxLength={1000}
              value={reviewNote}
              onChange={(event) => setReviewNote(event.target.value)}
              placeholder="Add context for this review"
            />
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={reviewMutation.isPending} onClick={() => setReviewTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={reviewMutation.isPending}
              onClick={() => reviewTarget && reviewMutation.mutate({
                userId: reviewTarget.userId,
                outcome: reviewOutcome,
                note: reviewNote.trim() || undefined,
              })}
            >
              {reviewMutation.isPending && <LoaderCircle className="size-4 animate-spin" />}
              Save review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmation !== null} onOpenChange={(open) => !open && !pendingAction && setConfirmation(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmationTitle}</DialogTitle>
            <DialogDescription>
              {confirmation?.type === "lock"
                ? `Lock ${confirmation.email}? You can unlock the account later.`
                : confirmation?.type === "unlock"
                  ? `Unlock ${confirmation.email}? The account will be able to sign in again.`
                  : `Reset the password for ${confirmation?.email ?? "this account"}? The user will be required to change it at the next sign-in.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pendingAction} onClick={() => setConfirmation(null)}>
              Cancel
            </Button>
            <Button type="button" disabled={pendingAction} onClick={confirmAction}>
              {pendingAction && <LoaderCircle className="size-4 animate-spin" />}
              {confirmation?.type === "lock"
                ? "Lock account"
                : confirmation?.type === "unlock"
                  ? "Unlock account"
                  : "Reset password"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
