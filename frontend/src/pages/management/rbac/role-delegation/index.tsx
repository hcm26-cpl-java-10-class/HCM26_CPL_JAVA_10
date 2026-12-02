import ActionButton from "@/components/datatable/common/ActionButton";
import { ProTable } from "@/components/datatable/ProTable";
import { useProTable } from "@/components/datatable/hook/useProTable";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { RbacTextarea } from "@/pages/management/rbac/components/RbacTextarea";
import { usePermissions } from "@/hooks/usePermissions";
import type { EntitySchema } from "@/types";
import { ADMIN_ROLE, normalizeRole } from "@/utils/rbac.utils";
import { useMutation, useQuery } from "@tanstack/react-query";
import axios from "axios";
import { Check, ChevronsUpDown, Eye, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import {
  roleDelegationApi,
  type RoleDelegationDTO,
  type RoleDelegationOptions,
  type RoleDelegationStatus,
} from "./roleDelegation.api";

const STATUS_OPTIONS: { label: string; value: RoleDelegationStatus }[] = [
  { label: "Scheduled", value: "SCHEDULED" },
  { label: "Active", value: "ACTIVE" },
  { label: "Expired", value: "EXPIRED" },
  { label: "Revoked", value: "REVOKED" },
];

const statusStyles: Record<RoleDelegationStatus, string> = {
  SCHEDULED:
    "border-blue-300 bg-blue-100 text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200",
  ACTIVE:
    "border-green-300 bg-green-100 text-green-900 dark:border-green-800 dark:bg-green-950 dark:text-green-200",
  EXPIRED:
    "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  REVOKED:
    "border-red-300 bg-red-100 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
};

function getErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError(error)) {
    const message = (error.response?.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof message === "string" && message.trim()) return message;
  }
  return error instanceof Error ? error.message : fallback;
}

function formatDateTime(value: unknown) {
  if (typeof value !== "string" || !value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function toLocalDateTimeInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function getRemainingTime(value: string, now: number) {
  const remainingMs = new Date(value).getTime() - now;
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return "Ending soon";
  const totalHours = Math.floor(remainingMs / (60 * 60 * 1000));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h left`;
  return `${Math.max(1, Math.floor(remainingMs / 60_000))}m left`;
}

function buildDelegationSchema(
  options: RoleDelegationOptions | undefined,
  now: number,
): EntitySchema {
  const roles = options?.roleFilterOptions ?? [];
  return {
    entityName: "role-delegation",
    idField: "id",
    fields: [
      {
        name: "id",
        label: "#",
        type: "number",
        sortable: true,
        width: 70,
        minWidth: 60,
      },
      {
        name: "delegatorName",
        label: "Delegator",
        type: "text",
        sortable: false,
        width: 190,
        minWidth: 160,
        renderCell: (value, row) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{String(value ?? "—")}</p>
            <p className="truncate text-xs text-muted-foreground">
              {String(row.delegatorEmail ?? "—")}
            </p>
          </div>
        ),
      },
      {
        name: "delegateeName",
        label: "Delegatee",
        type: "text",
        sortable: false,
        width: 190,
        minWidth: 160,
        renderCell: (value, row) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{String(value ?? "—")}</p>
            <p className="truncate text-xs text-muted-foreground">
              {String(row.delegateeEmail ?? "—")}
            </p>
          </div>
        ),
      },
      {
        name: "roleId",
        label: "Delegated Role",
        type: "select",
        sortable: false,
        filterable: true,
        filterType: "select",
        filterMultiple: false,
        filterOptions: roles.map((role) => ({
          label: role.name,
          value: String(role.id),
        })),
        width: 170,
        minWidth: 145,
        renderCell: (_value, row) => (
          <Badge variant="secondary" className="max-w-full truncate">
            {String(row.roleName ?? "Deleted role")}
          </Badge>
        ),
      },
      {
        name: "startAt",
        label: "Validity Period",
        type: "datetime",
        sortable: true,
        width: 250,
        minWidth: 225,
        renderCell: (value, row) => (
          <div className="whitespace-nowrap">
            <p className="tabular-nums">
              {formatDateTime(value)} <span className="text-muted-foreground">→</span>{" "}
              {formatDateTime(row.endAt)}
            </p>
            {row.status === "ACTIVE" && (
              <p className="mt-0.5 text-xs font-medium text-green-700 dark:text-green-300">
                {getRemainingTime(String(row.endAt), now)}
              </p>
            )}
          </div>
        ),
      },
      {
        name: "status",
        label: "Status",
        type: "select",
        sortable: true,
        filterable: true,
        filterType: "select",
        filterMultiple: false,
        filterOptions: STATUS_OPTIONS,
        width: 130,
        minWidth: 115,
        renderCell: (value) => {
          const status = String(value ?? "SCHEDULED") as RoleDelegationStatus;
          return (
            <Badge
              variant="outline"
              className={statusStyles[status] ?? statusStyles.SCHEDULED}
            >
              {status.charAt(0) + status.slice(1).toLowerCase()}
            </Badge>
          );
        },
      },
    ],
  };
}

export default function RoleDelegationsPage() {
  const { activeRole, user } = usePermissions();
  const normalizedRole = normalizeRole(activeRole);
  const isAdmin =
    normalizedRole === ADMIN_ROLE || normalizedRole === "SYSTEM_ADMIN";
  const currentEmail = user.email.trim().toLowerCase();
  const [now, setNow] = useState(() => Date.now());
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [roleId, setRoleId] = useState("");
  const [delegateeId, setDelegateeId] = useState("");
  const [delegateeSearch, setDelegateeSearch] = useState("");
  const [delegateePickerOpen, setDelegateePickerOpen] = useState(false);
  const [startAt, setStartAt] = useState("");
  const [endAt, setEndAt] = useState("");
  const [reason, setReason] = useState("");
  const [reasonLimitAttempted, setReasonLimitAttempted] = useState(false);
  const [formError, setFormError] = useState("");
  const [viewingDelegation, setViewingDelegation] =
    useState<RoleDelegationDTO | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<RoleDelegationDTO | null>(
    null,
  );
  const [revokeReason, setRevokeReason] = useState("");
  const [revokeReasonLimitAttempted, setRevokeReasonLimitAttempted] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const optionsQuery = useQuery({
    queryKey: ["role-delegations", "options"],
    queryFn: roleDelegationApi.getOptions,
    staleTime: 60 * 1000,
  });
  const options = optionsQuery.data;
  const schema = useMemo(() => buildDelegationSchema(options, now), [options, now]);
  const table = useProTable(roleDelegationApi, schema, {
    queryKeyRoot: "role-delegations",
    permissionOverrides: {
      canRead: true,
      canCreate: true,
      canUpdate: true,
      canDelete: false,
      canImport: false,
      canExport: false,
    },
  });
  const tableWithResetFilters = {
    ...table,
    setFilters: (updater: unknown) => {
      table.setPage(0);
      table.setFilters(updater);
    },
    setSearch: (search: string) => {
      table.setPage(0);
      table.setSearch(search);
    },
  };

  const createMutation = useMutation({
    mutationFn: () =>
      roleDelegationApi.create({
        delegateeId: Number(delegateeId),
        roleId: Number(roleId),
        startAt,
        endAt,
        reason: reason.trim(),
      }),
    onSuccess: () => {
      toast.success("Role delegation created.");
      setCreateDrawerOpen(false);
      resetCreateForm();
      void table.refetch();
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Unable to create the delegation.")),
  });

  const revokeMutation = useMutation({
    mutationFn: ({ id, revokeNote }: { id: number; revokeNote: string }) =>
      roleDelegationApi.revoke(id, revokeNote.trim()),
    onSuccess: () => {
      toast.success("Role delegation revoked.");
      setRevokeTarget(null);
      setRevokeReason("");
      setRevokeReasonLimitAttempted(false);
      void table.refetch();
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Unable to revoke the delegation.")),
  });

  function resetCreateForm() {
    const start = new Date();
    setRoleId("");
    setDelegateeId("");
    setDelegateeSearch("");
    setStartAt(toLocalDateTimeInput(start));
    setEndAt(toLocalDateTimeInput(new Date(start.getTime() + 24 * 60 * 60 * 1000)));
    setReason("");
    setReasonLimitAttempted(false);
    setFormError("");
  }

  function openCreateDrawer() {
    resetCreateForm();
    setCreateDrawerOpen(true);
  }

  const submitCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!roleId) {
      setFormError("Select a role to delegate.");
      return;
    }
    if (!delegateeId) {
      setFormError("Select a delegatee.");
      return;
    }
    if (!startAt || !endAt || new Date(endAt) <= new Date(startAt)) {
      setFormError("End time must be after start time.");
      return;
    }
    if (!reason.trim()) {
      setFormError("Reason is required.");
      return;
    }
    if (reasonLimitAttempted) return;
    setFormError("");
    createMutation.mutate();
  };

  const submitRevoke = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!revokeTarget) return;
    if (revokeReasonLimitAttempted) return;
    revokeMutation.mutate({
      id: revokeTarget.id,
      revokeNote: revokeReason.trim(),
    });
  };

  const filteredUsers = useMemo(() => {
    const query = delegateeSearch.trim().toLowerCase();
    return (options?.eligibleUsers ?? []).filter((candidate) =>
      `${candidate.name} ${candidate.email}`.toLowerCase().includes(query),
    );
  }, [delegateeSearch, options?.eligibleUsers]);
  const selectedDelegatee = options?.eligibleUsers.find(
    (candidate) => String(candidate.id) === delegateeId,
  );

  return (
    <MainLayout pathName={{ "role-delegations": "Role Delegations" }}>
      <div className="flex h-full w-full min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Role Delegations</h1>
            <p className="text-sm text-muted-foreground">
              Grant a role temporarily and track its automatic expiration.
            </p>
          </div>
          <Button type="button" onClick={openCreateDrawer}>
            <Plus />
            Delegate Role
          </Button>
        </div>

        {optionsQuery.isError && (
          <div className="rounded-md border border-destructive/30 px-4 py-3 text-sm text-destructive">
            Unable to load role and user options.{" "}
            <button
              type="button"
              className="underline"
              onClick={() => void optionsQuery.refetch()}
            >
              Try again
            </button>
          </div>
        )}

        <ProTable<RoleDelegationDTO>
          table={tableWithResetFilters}
          mode="default"
          hideCreate
          selectable={false}
          showIndex={false}
          headerActions={null}
          actionsColumnWidth={190}
          renderRowActions={(delegation) => {
            const canRevoke =
              isAdmin ||
              delegation.delegatorEmail.trim().toLowerCase() === currentEmail;
            return (
              <div className="flex items-center gap-1">
                <ActionButton
                  onClick={() => setViewingDelegation(delegation)}
                  tooltip="View"
                  icon={<Eye size={14} />}
                />
                {(delegation.status === "ACTIVE" ||
                  delegation.status === "SCHEDULED") &&
                  canRevoke && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 border-red-300 px-2 text-red-700 hover:bg-red-50 hover:text-red-800"
                      onClick={() => {
                        setRevokeTarget(delegation);
                        setRevokeReason("");
                        setRevokeReasonLimitAttempted(false);
                      }}
                    >
                      <X />
                      Revoke
                    </Button>
                  )}
              </div>
            );
          }}
        />
      </div>

      <Sheet
        open={createDrawerOpen}
        onOpenChange={(open) => {
          setCreateDrawerOpen(open);
          if (!open && !createMutation.isPending) resetCreateForm();
        }}
      >
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
          <SheetHeader className="border-b">
            <SheetTitle>Delegate Role</SheetTitle>
            <SheetDescription>
              Assign an active role to another user for a limited period.
            </SheetDescription>
          </SheetHeader>
          <form
            onSubmit={submitCreate}
            className="flex min-h-0 flex-1 flex-col"
            noValidate
          >
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="delegation-role">
                  Role <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={roleId}
                  onValueChange={(value) => {
                    setRoleId(value);
                    setFormError("");
                  }}
                  disabled={
                    optionsQuery.isPending ||
                    (options?.delegableRoles.length ?? 0) === 0
                  }
                >
                  <SelectTrigger id="delegation-role" className="w-full">
                    <SelectValue placeholder="Select an active role" />
                  </SelectTrigger>
                  <SelectContent>
                    {(options?.delegableRoles ?? []).map((role) => (
                      <SelectItem key={role.id} value={String(role.id)}>
                        {role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {optionsQuery.isError && (
                  <p className="text-sm text-destructive">
                    Unable to load active roles.
                  </p>
                )}
                {optionsQuery.isSuccess &&
                  optionsQuery.data.delegableRoles.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      No active roles are available for delegation.
                    </p>
                  )}
              </div>

              <div className="grid gap-2">
                <Label>
                  Delegatee <span className="text-destructive">*</span>
                </Label>
                <Popover
                  open={delegateePickerOpen}
                  onOpenChange={setDelegateePickerOpen}
                >
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      role="combobox"
                      aria-expanded={delegateePickerOpen}
                      disabled={optionsQuery.isPending || optionsQuery.isError}
                      className="w-full justify-between font-normal"
                    >
                      <span className="truncate">
                        {selectedDelegatee
                          ? `${selectedDelegatee.name} (${selectedDelegatee.email})`
                          : "Search and select a user"}
                      </span>
                      <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-[var(--radix-popover-trigger-width)] p-0"
                  >
                    <div className="relative border-b p-2">
                      <Search className="absolute left-4 top-4 size-4 text-muted-foreground" />
                      <Input
                        value={delegateeSearch}
                        onChange={(event) => setDelegateeSearch(event.target.value)}
                        placeholder="Search users..."
                        className="pl-8"
                      />
                    </div>
                    <div className="max-h-64 overflow-y-auto p-1">
                      {filteredUsers.length === 0 ? (
                        <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                          No active users found.
                        </p>
                      ) : (
                        filteredUsers.map((candidate) => (
                          <button
                            key={candidate.id}
                            type="button"
                            className="flex w-full items-center gap-2 rounded-sm px-3 py-2 text-left text-sm hover:bg-accent"
                            onClick={() => {
                              setDelegateeId(String(candidate.id));
                              setDelegateePickerOpen(false);
                              setFormError("");
                            }}
                          >
                            <Check
                              className={`size-4 ${
                                String(candidate.id) === delegateeId
                                  ? "opacity-100"
                                  : "opacity-0"
                              }`}
                            />
                            <span className="min-w-0">
                              <span className="block truncate font-medium">
                                {candidate.name}
                              </span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {candidate.email}
                              </span>
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </PopoverContent>
                </Popover>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="delegation-start">
                    Start At <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="delegation-start"
                    type="datetime-local"
                    value={startAt}
                    onChange={(event) => {
                      setStartAt(event.target.value);
                      setFormError("");
                    }}
                    required
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="delegation-end">
                    End At <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="delegation-end"
                    type="datetime-local"
                    value={endAt}
                    onChange={(event) => {
                      setEndAt(event.target.value);
                      setFormError("");
                    }}
                    required
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {[1, 3, 7, 14].map((days) => (
                  <Button
                    key={days}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const base = startAt ? new Date(startAt) : new Date();
                      if (Number.isNaN(base.getTime())) return;
                      setEndAt(
                        toLocalDateTimeInput(
                          new Date(base.getTime() + days * 24 * 60 * 60 * 1000),
                        ),
                      );
                      setFormError("");
                    }}
                  >
                    +{days} {days === 1 ? "Day" : "Days"}
                  </Button>
                ))}
              </div>

              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="delegation-reason">
                    Reason <span className="text-destructive">*</span>
                  </Label>
                  <span className={`text-xs tabular-nums ${reasonLimitAttempted ? "text-destructive" : "text-muted-foreground"}`}>
                    {reason.length} / 1000
                  </span>
                </div>
                <RbacTextarea
                  id="delegation-reason"
                  value={reason}
                  characterLimit={1000}
                  onLimitAttempt={setReasonLimitAttempted}
                  onValueClamp={setReason}
                  placeholder="Explain why this role is being delegated."
                  aria-invalid={reasonLimitAttempted || Boolean(formError && !reason.trim())}
                  className={`w-full h-28 max-h-28 min-h-28 resize-none [field-sizing:fixed] overflow-y-auto overflow-x-hidden break-words ${reasonLimitAttempted || (formError && !reason.trim()) ? "border-destructive focus-visible:ring-destructive" : ""}`}
                  onChange={(event) => {
                    setReason(event.target.value);
                    setFormError("");
                  }}
                />
                {reasonLimitAttempted && (
                  <p className="text-sm text-destructive" role="alert">Reason must not exceed 1,000 characters.</p>
                )}
              </div>
              {formError && (
                <p className="text-sm text-destructive">{formError}</p>
              )}
            </div>
            <SheetFooter className="border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateDrawerOpen(false)}
                disabled={createMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  createMutation.isPending ||
                  !roleId ||
                  !delegateeId ||
                  !startAt ||
                  !endAt ||
                  !reason.trim() ||
                  reasonLimitAttempted ||
                  optionsQuery.isError
                }
              >
                {createMutation.isPending ? "Saving..." : "Create Delegation"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Sheet
        open={viewingDelegation !== null}
        onOpenChange={(open) => {
          if (!open) setViewingDelegation(null);
        }}
      >
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
          <SheetHeader className="border-b">
            <SheetTitle>Role Delegation</SheetTitle>
            <SheetDescription>
              Delegation #{viewingDelegation?.id ?? "—"} details and history.
            </SheetDescription>
          </SheetHeader>
          {viewingDelegation && (
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
              <Detail label="Delegator">
                <span className="font-medium">{viewingDelegation.delegatorName}</span>
                <span className="block text-sm text-muted-foreground">
                  {viewingDelegation.delegatorEmail}
                </span>
              </Detail>
              <Detail label="Delegatee">
                <span className="font-medium">{viewingDelegation.delegateeName}</span>
                <span className="block text-sm text-muted-foreground">
                  {viewingDelegation.delegateeEmail}
                </span>
              </Detail>
              <Detail label="Delegated Role">
                <Badge variant="secondary">{viewingDelegation.roleName}</Badge>
              </Detail>
              <Detail label="Status">
                <DelegationStatusBadge status={viewingDelegation.status} />
              </Detail>
              <Detail label="Validity Period">
                <p>{formatDateTime(viewingDelegation.startAt)}</p>
                <p className="text-muted-foreground">
                  through {formatDateTime(viewingDelegation.endAt)}
                </p>
              </Detail>
              <Detail label="Reason">
                <p className="whitespace-pre-wrap break-words">
                  {viewingDelegation.reason}
                </p>
              </Detail>
              <Detail label="Created At">
                {formatDateTime(viewingDelegation.createdAt)}
              </Detail>
              <Detail label="Revoked At">
                {viewingDelegation.revokedAt
                  ? formatDateTime(viewingDelegation.revokedAt)
                  : "Not revoked"}
              </Detail>
              <Detail label="Revoke Reason">
                <p className="whitespace-pre-wrap break-words">
                  {viewingDelegation.revokeReason || "—"}
                </p>
              </Detail>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open && !revokeMutation.isPending) {
            setRevokeTarget(null);
            setRevokeReason("");
          }
        }}
      >
        <DialogContent>
          <form onSubmit={submitRevoke}>
            <DialogHeader>
              <DialogTitle>Revoke Role Delegation</DialogTitle>
              <DialogDescription>
                Revoke {revokeTarget?.roleName} for{" "}
                {revokeTarget?.delegateeName}. This action takes effect immediately.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-2 py-4">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="delegation-revoke-reason">Revoke Reason</Label>
                <span className={`text-xs tabular-nums ${revokeReasonLimitAttempted ? "text-destructive" : "text-muted-foreground"}`}>
                  {revokeReason.length} / 500
                </span>
              </div>
              <RbacTextarea
                id="delegation-revoke-reason"
                value={revokeReason}
                characterLimit={500}
                onLimitAttempt={setRevokeReasonLimitAttempted}
                onValueClamp={setRevokeReason}
                placeholder="Optional reason for revoking this delegation."
                aria-invalid={revokeReasonLimitAttempted}
                className={`w-full h-28 max-h-28 min-h-28 resize-none [field-sizing:fixed] overflow-y-auto overflow-x-hidden break-words ${revokeReasonLimitAttempted ? "border-destructive focus-visible:ring-destructive" : ""}`}
                onChange={(event) => setRevokeReason(event.target.value)}
              />
              {revokeReasonLimitAttempted && (
                <p className="text-sm text-destructive" role="alert">Revoke reason must not exceed 500 characters.</p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRevokeTarget(null)}
                disabled={revokeMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={revokeMutation.isPending || revokeReasonLimitAttempted}
              >
                {revokeMutation.isPending ? "Revoking..." : "Revoke Delegation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}

function DelegationStatusBadge({ status }: { status: RoleDelegationStatus }) {
  return (
    <Badge variant="outline" className={statusStyles[status]}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="text-sm">{children}</div>
    </div>
  );
}
