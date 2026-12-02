import { useState } from "react";
import {
    useMutation,
    useQuery,
    useQueryClient,
} from "@tanstack/react-query";
import {
    AlertTriangle,
    Ban,
    CalendarPlus,
    CheckCircle2,
    Globe,
    History,
    KeyRound,
    LogOut,
    ShieldAlert,
    ShieldCheck,
} from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    AuditHistoryExplorer,
    type AuditHistoryScope,
} from "@/components/audit/AuditHistoryExplorer";
import {
    securityAlertApi,
    type BlockedIpDTO,
    type BlockedUserDTO,
    type SecurityAlertDTO,
    type SecurityAlertStatus,
} from "@/api/features/audit/security-alert.api";

type DialogState =
    | {
          mode: "block" | "extend" | "block-ip";
          userId: number | null;
          ip?: string;
          label: string;
          currentUntil: string | null;
      }
    | null;

const PRESET_DAYS = [1, 3, 7, 30];

const TYPE_LABEL: Record<string, string> = {
    RATE_LIMIT: "Request spam (F5)",
    REPEATED_DENIED: "Repeated unauthorized access",
    BLOCKED_ATTEMPT: "Blocked user tried to sign in",
    MASS_DELETE: "Mass deletion",
    MASS_EXPORT: "Mass data export",
    PRIVILEGE_CHANGE: "Role / permission changes",
    NEW_IP_LOGIN: "Sign-in from a new IP",
    MANY_SESSIONS: "Too many open sessions",
};

const STATUS_STYLE: Record<SecurityAlertStatus, string> = {
    OPEN: "bg-red-500/10 text-red-600 dark:text-red-400",
    BLOCKED: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
    DISMISSED: "bg-muted text-muted-foreground",
};

/** End of a block of `days` days counted from `from` (00:00 of the following day), like the backend. */
function blockEnd(from: Date, days: number) {
    const end = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    end.setDate(end.getDate() + days);
    return end;
}

function daysLeft(until: string | null) {
    if (!until) return null;
    const ms = new Date(until).getTime() - Date.now();
    if (ms <= 0) return null;
    return Math.max(1, Math.ceil(ms / 86_400_000));
}

function formatDateTime(value: string | null) {
    if (!value) return "—";
    return new Date(value).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function alertSummary(alert: SecurityAlertDTO) {
    const window = `${alert.windowSeconds}s`;

    switch (alert.type) {
        case "BLOCKED_ATTEMPT":
            return "Tried to sign in while blocked";
        case "RATE_LIMIT":
            return `${alert.requestCount} requests in ${window}`;
        case "MASS_DELETE":
            return `${alert.requestCount} deletions in ${window}`;
        case "MASS_EXPORT":
            return `${alert.requestCount} exports in ${window}`;
        case "PRIVILEGE_CHANGE":
            return `${alert.requestCount} role / permission changes in ${window}`;
        case "NEW_IP_LOGIN":
            return "Signed in from an IP address not used before";
        case "MANY_SESSIONS":
            return `${alert.requestCount} active sessions`;
        default:
            return `${alert.requestCount} denied calls in ${window}`;
    }
}

function errorMessage(error: unknown) {
    const data = (error as { response?: { data?: { message?: string } } })
        ?.response?.data;
    return data?.message ?? "Something went wrong. Please try again.";
}

export function AuditSecurityPanel() {
    const queryClient = useQueryClient();
    const [statusFilter, setStatusFilter] = useState<
        SecurityAlertStatus | "ALL"
    >("OPEN");
    const [dialog, setDialog] = useState<DialogState>(null);
    const [history, setHistory] = useState<AuditHistoryScope | null>(null);

    const alertsQuery = useQuery({
        queryKey: ["security-alerts", statusFilter],
        queryFn: () =>
            securityAlertApi.getAlerts(
                statusFilter === "ALL" ? undefined : statusFilter,
                0,
                50,
            ),
        refetchInterval: 15_000,
    });

    const blockedQuery = useQuery({
        queryKey: ["security-blocked-users"],
        queryFn: securityAlertApi.getBlockedUsers,
        refetchInterval: 30_000,
    });

    const blockedIpsQuery = useQuery({
        queryKey: ["security-blocked-ips"],
        queryFn: securityAlertApi.getBlockedIps,
        refetchInterval: 30_000,
    });

    const [notice, setNotice] = useState<string | null>(null);

    const refresh = () => {
        void queryClient.invalidateQueries({ queryKey: ["security-blocked-ips"] });
        void queryClient.invalidateQueries({ queryKey: ["security-alerts"] });
        void queryClient.invalidateQueries({
            queryKey: ["security-open-count"],
        });
        void queryClient.invalidateQueries({
            queryKey: ["security-blocked-users"],
        });
        void queryClient.invalidateQueries({ queryKey: ["audit-logs"] });
    };

    const dismissMutation = useMutation({
        mutationFn: securityAlertApi.dismiss,
        onSuccess: refresh,
    });

    const unblockMutation = useMutation({
        mutationFn: securityAlertApi.unblockUser,
        onSuccess: refresh,
    });

    const unblockIpMutation = useMutation({
        mutationFn: securityAlertApi.unblockIp,
        onSuccess: refresh,
    });

    const signOutMutation = useMutation({
        mutationFn: securityAlertApi.forceLogout,
        onSuccess: () => setNotice("The user was signed out of all devices."),
        onError: (error) => setNotice(errorMessage(error)),
    });

    const resetPasswordMutation = useMutation({
        mutationFn: securityAlertApi.resetPassword,
        onSuccess: () =>
            setNotice(
                "The user was signed out and a password reset e-mail was sent.",
            ),
        onError: (error) => setNotice(errorMessage(error)),
    });

    const alerts = alertsQuery.data?.content ?? [];
    const blockedIps: BlockedIpDTO[] = blockedIpsQuery.data ?? [];
    const blocked = blockedQuery.data ?? [];

    return (
        <div className="space-y-4">
            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 md:px-5">
                    <div>
                        <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                            <ShieldAlert className="h-4 w-4 text-red-500" />
                            Security alerts
                        </h2>
                        <p className="text-xs text-muted-foreground">
                            Raised automatically on request spam or repeated
                            unauthorized access. Admins are notified and decide
                            whether to block.
                        </p>
                    </div>

                    <div className="inline-flex rounded-lg border border-border bg-background p-0.5 text-xs">
                        {(["OPEN", "BLOCKED", "DISMISSED", "ALL"] as const).map(
                            (item) => (
                                <button
                                    key={item}
                                    type="button"
                                    onClick={() => setStatusFilter(item)}
                                    className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                                        statusFilter === item
                                            ? "bg-indigo-600 text-white"
                                            : "text-muted-foreground hover:text-foreground"
                                    }`}
                                >
                                    {item.toLowerCase()}
                                </button>
                            ),
                        )}
                    </div>
                </div>

                {alertsQuery.isLoading ? (
                    <div className="px-5 py-10 text-center text-sm text-muted-foreground">
                        Loading alerts…
                    </div>
                ) : alerts.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 px-5 py-10 text-center text-sm text-muted-foreground">
                        <ShieldCheck className="h-6 w-6 text-emerald-500" />
                        No {statusFilter === "ALL" ? "" : statusFilter.toLowerCase()}{" "}
                        security alerts.
                    </div>
                ) : (
                    <ul className="divide-y divide-border">
                        {alerts.map((alert) => (
                            <AlertRow
                                key={alert.id}
                                alert={alert}
                                busy={dismissMutation.isPending}
                                onSignOut={() => {
                                    if (
                                        alert.userId &&
                                        window.confirm(
                                            `Sign ${alert.userEmail ?? "this user"} out of all devices?`,
                                        )
                                    ) {
                                        signOutMutation.mutate(alert.userId);
                                    }
                                }}
                                onResetPassword={() => {
                                    if (
                                        alert.userId &&
                                        window.confirm(
                                            `Sign ${alert.userEmail ?? "this user"} out and send a password reset e-mail?`,
                                        )
                                    ) {
                                        resetPasswordMutation.mutate(
                                            alert.userId,
                                        );
                                    }
                                }}
                                onBlockIp={() =>
                                    alert.ipAddress &&
                                    setDialog({
                                        mode: "block-ip",
                                        userId: null,
                                        ip: alert.ipAddress,
                                        label: alert.ipAddress,
                                        currentUntil: null,
                                    })
                                }
                                onHistory={() =>
                                    alert.userId &&
                                    setHistory({
                                        entityType: "USER",
                                        entityId: String(alert.userId),
                                    })
                                }
                                onDismiss={() =>
                                    dismissMutation.mutate(alert.id)
                                }
                                onBlock={() =>
                                    alert.userId &&
                                    setDialog({
                                        mode: alert.blockedUntil
                                            ? "extend"
                                            : "block",
                                        userId: alert.userId,
                                        label: alert.userEmail ?? "",
                                        currentUntil: alert.blockedUntil,
                                    })
                                }
                            />
                        ))}
                    </ul>
                )}
            </section>

            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                <div className="border-b border-border px-4 py-3 md:px-5">
                    <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Ban className="h-4 w-4 text-amber-500" />
                        Blocked users
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-foreground/70">
                            {blocked.length}
                        </span>
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Blocked accounts are unlocked automatically at the end
                        date. You can also unblock or extend them at any time.
                    </p>
                </div>

                {blocked.length === 0 ? (
                    <div className="px-5 py-8 text-center text-sm text-muted-foreground">
                        No user is blocked right now.
                    </div>
                ) : (
                    <ul className="divide-y divide-border">
                        {blocked.map((user) => (
                            <BlockedRow
                                key={user.userId}
                                user={user}
                                busy={unblockMutation.isPending}
                                onHistory={() =>
                                    setHistory({
                                        entityType: "USER",
                                        entityId: String(user.userId),
                                    })
                                }
                                onUnblock={() =>
                                    unblockMutation.mutate(user.userId)
                                }
                                onExtend={() =>
                                    setDialog({
                                        mode: "extend",
                                        userId: user.userId,
                                        label: user.email,
                                        currentUntil: user.blockedUntil,
                                    })
                                }
                            />
                        ))}
                    </ul>
                )}

                {unblockMutation.isError && (
                    <p className="border-t border-border px-5 py-2 text-xs text-red-600">
                        {errorMessage(unblockMutation.error)}
                    </p>
                )}
            </section>

            {notice && (
                <p className="rounded-lg border border-border bg-card px-4 py-2 text-xs text-foreground/80">
                    {notice}
                </p>
            )}

            <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                <div className="border-b border-border px-4 py-3 md:px-5">
                    <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                        <Globe className="h-4 w-4 text-amber-500" />
                        Blocked IP addresses
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground/70">
                            {blockedIps.length}
                        </span>
                    </h2>
                    <p className="text-xs text-muted-foreground">
                        Requests from these addresses are rejected until the end
                        date, even without an account.
                    </p>
                </div>

                {blockedIps.length === 0 ? (
                    <div className="px-5 py-6 text-center text-sm text-muted-foreground">
                        No IP address is blocked right now.
                    </div>
                ) : (
                    <ul className="divide-y divide-border">
                        {blockedIps.map((entry) => (
                            <li
                                key={entry.ipAddress}
                                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5"
                            >
                                <div className="min-w-0">
                                    <p className="text-sm font-medium text-foreground">
                                        {entry.ipAddress}
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                        Blocked until{" "}
                                        {formatDateTime(entry.blockedUntil)}
                                        {entry.reason
                                            ? ` · ${entry.reason}`
                                            : ""}
                                        {entry.blockedBy
                                            ? ` · by ${entry.blockedBy}`
                                            : ""}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={unblockIpMutation.isPending}
                                    onClick={() =>
                                        unblockIpMutation.mutate(
                                            entry.ipAddress,
                                        )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    Unblock
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            {history && (
                <AuditHistoryExplorer
                    initialScope={history}
                    onClose={() => setHistory(null)}
                />
            )}

            {dialog && (
                <BlockDialog
                    state={dialog}
                    onClose={() => setDialog(null)}
                    onDone={() => {
                        setDialog(null);
                        refresh();
                    }}
                />
            )}
        </div>
    );
}

function AlertRow({
    alert,
    busy,
    onDismiss,
    onBlock,
    onHistory,
    onSignOut,
    onResetPassword,
    onBlockIp,
}: {
    alert: SecurityAlertDTO;
    busy: boolean;
    onDismiss: () => void;
    onBlock: () => void;
    onHistory: () => void;
    onSignOut: () => void;
    onResetPassword: () => void;
    onBlockIp: () => void;
}) {
    const isOpen = alert.status === "OPEN";

    return (
        <li className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 md:px-5">
            <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-red-500" />
                    <span className="text-sm font-semibold text-foreground">
                        {TYPE_LABEL[alert.type] ?? alert.type}
                    </span>
                    <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[alert.status]}`}
                    >
                        {alert.status}
                    </span>
                    {alert.hits > 1 && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-foreground/70">
                            repeated {alert.hits}×
                        </span>
                    )}
                </div>

                <p className="text-sm text-foreground/80">
                    <span className="font-medium">
                        {alert.userEmail ?? "Not signed in"}
                    </span>
                    {alert.ipAddress && (
                        <span className="text-muted-foreground">
                            {" "}
                            · IP {alert.ipAddress}
                        </span>
                    )}
                </p>

                <p className="text-xs text-muted-foreground">
                    {alertSummary(alert)}
                    {alert.lastPath ? ` · last path ${alert.lastPath}` : ""} ·
                    first seen {formatDateTime(alert.createdAt)} · last seen{" "}
                    {formatDateTime(alert.lastSeenAt)}
                </p>

                {alert.blockedUntil && (
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        This user is blocked until{" "}
                        {formatDateTime(alert.blockedUntil)}. Manage it in
                        Blocked users below.
                    </p>
                )}
                {!isOpen && alert.resolvedBy && (
                    <p className="text-xs text-muted-foreground">
                        Handled by {alert.resolvedBy} on{" "}
                        {formatDateTime(alert.resolvedAt)}
                    </p>
                )}
                {!alert.userId && (
                    <p className="text-xs text-muted-foreground">
                        No account is linked to this alert (IP only). You can
                        block the IP address instead.
                    </p>
                )}
            </div>

            <div className="flex shrink-0 gap-2">
                {alert.userId && (
                    <button
                        type="button"
                        onClick={onHistory}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground/80 hover:bg-muted"
                    >
                        <History className="h-3.5 w-3.5" />
                        History
                    </button>
                )}
                {isOpen && alert.userId && (
                    <>
                        <button
                            type="button"
                            disabled={busy}
                            onClick={onSignOut}
                            title="End all login sessions of this user"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground/80 hover:bg-muted disabled:opacity-50"
                        >
                            <LogOut className="h-3.5 w-3.5" />
                            Sign out
                        </button>
                        <button
                            type="button"
                            disabled={busy}
                            onClick={onResetPassword}
                            title="Sign out and e-mail a password reset link"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground/80 hover:bg-muted disabled:opacity-50"
                        >
                            <KeyRound className="h-3.5 w-3.5" />
                            Reset password
                        </button>
                    </>
                )}
                {isOpen && !alert.userId && alert.ipAddress && (
                    <button
                        type="button"
                        onClick={onBlockIp}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-red-700"
                    >
                        <Globe className="h-3.5 w-3.5" />
                        Block IP
                    </button>
                )}
                {isOpen && alert.userId && !alert.blockedUntil && (
                    <button
                        type="button"
                        onClick={onBlock}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-red-700"
                    >
                        <Ban className="h-3.5 w-3.5" />
                        Block user
                    </button>
                )}
                {isOpen && (
                    <button
                        type="button"
                        disabled={busy}
                        onClick={onDismiss}
                        title="Mark as reviewed (no action needed)"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground/80 hover:bg-muted disabled:opacity-50"
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Dismiss
                    </button>
                )}
            </div>
        </li>
    );
}

function BlockedRow({
    user,
    busy,
    onUnblock,
    onExtend,
    onHistory,
}: {
    user: BlockedUserDTO;
    busy: boolean;
    onUnblock: () => void;
    onExtend: () => void;
    onHistory: () => void;
}) {
    return (
        <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
            <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                    {user.fullName ? `${user.fullName} · ` : ""}
                    {user.email}
                </p>
                <p className="text-xs text-muted-foreground">
                    Blocked until {formatDateTime(user.blockedUntil)}
                    {daysLeft(user.blockedUntil) !== null
                        ? ` (${daysLeft(user.blockedUntil)} ${daysLeft(user.blockedUntil) === 1 ? "day" : "days"} left)`
                        : ""}
                    {user.reason ? ` · ${user.reason}` : ""}
                </p>
            </div>

            <div className="flex gap-2">
                <button
                    type="button"
                    onClick={onHistory}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground/80 hover:bg-muted"
                >
                    <History className="h-3.5 w-3.5" />
                    History
                </button>
                <button
                    type="button"
                    onClick={onExtend}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground/80 hover:bg-muted"
                >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    Extend
                </button>
                <button
                    type="button"
                    disabled={busy}
                    onClick={onUnblock}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
                >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Unblock
                </button>
            </div>
        </li>
    );
}

function BlockDialog({
    state,
    onClose,
    onDone,
}: {
    state: NonNullable<DialogState>;
    onClose: () => void;
    onDone: () => void;
}) {
    const [days, setDays] = useState(1);
    const [reason, setReason] = useState("");
    const isExtend = state.mode === "extend";
    const isIp = state.mode === "block-ip";

    const mutation = useMutation({
        mutationFn: async (): Promise<void> => {
            const payload = { days, reason: reason.trim() || undefined };
            if (isIp) {
                await securityAlertApi.blockIp({
                    ...payload,
                    ip: state.ip ?? "",
                });
                return;
            }
            const userId = state.userId as number;
            if (isExtend) {
                await securityAlertApi.extendBlock(userId, payload);
            } else {
                await securityAlertApi.blockUser(userId, payload);
            }
        },
        onSuccess: onDone,
    });

    const validDays = Number.isInteger(days) && days >= 1 && days <= 365;

    return (
        <Dialog open onOpenChange={(next) => !next && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>
                        {isExtend ? "Extend block" : isIp ? "Block IP address" : "Block user"}
                    </DialogTitle>
                    <DialogDescription>
                        {state.label}
                        {isExtend && state.currentUntil
                            ? ` is blocked until ${formatDateTime(state.currentUntil)}. The days below are added on top.`
                            : isIp
                              ? " will not be able to reach the system. It unlocks automatically at 00:00 after the last blocked day."
                              : " will not be able to use the system. The account unlocks automatically at 00:00 after the last blocked day."}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4">
                    <div>
                        <p className="mb-2 text-xs font-medium text-muted-foreground">
                            {isExtend ? "Extend by" : "Block for"}
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                            {PRESET_DAYS.map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setDays(preset)}
                                    className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                                        days === preset
                                            ? "border-indigo-600 bg-indigo-600 text-white"
                                            : "border-border text-foreground/80 hover:bg-muted"
                                    }`}
                                >
                                    {preset} {preset === 1 ? "day" : "days"}
                                </button>
                            ))}
                            <input
                                type="number"
                                min={1}
                                max={365}
                                value={days}
                                onChange={(event) =>
                                    setDays(Number(event.target.value))
                                }
                                aria-label="Number of days"
                                className="h-9 w-20 rounded-lg border border-border bg-background px-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
                            />
                        </div>
                    </div>

                    <p className="rounded-lg bg-muted px-3 py-2 text-xs text-foreground/80">
                        {validDays
                            ? `${isExtend ? "New end of block" : "Blocked until"}: ${formatDateTime(
                                  blockEnd(
                                      isExtend && state.currentUntil
                                          ? new Date(state.currentUntil)
                                          : new Date(),
                                      days,
                                  ).toISOString(),
                              )}`
                            : "Enter a number of days between 1 and 365."}
                    </p>

                    <div>
                        <label
                            htmlFor="block-reason"
                            className="mb-1 block text-xs font-medium text-muted-foreground"
                        >
                            Reason (optional)
                        </label>
                        <textarea
                            id="block-reason"
                            rows={3}
                            maxLength={500}
                            value={reason}
                            onChange={(event) => setReason(event.target.value)}
                            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
                            placeholder="e.g. 300 requests in 10 seconds"
                        />
                    </div>

                    {mutation.isError && (
                        <p className="text-xs text-red-600">
                            {errorMessage(mutation.error)}
                        </p>
                    )}

                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-lg border border-border px-3 py-1.5 text-sm text-foreground/80 hover:bg-muted"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={!validDays || mutation.isPending}
                            onClick={() => mutation.mutate()}
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                            {mutation.isPending
                                ? "Saving…"
                                : isExtend
                                  ? "Extend block"
                                  : isIp
                                    ? "Block IP"
                                    : "Block user"}
                        </button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
