import ActionButton from "@/components/datatable/common/ActionButton";
import { TooltipWrapper } from "@/components/datatable/common/TooltipWrapper";
import { ProTable } from "@/components/datatable/ProTable";
import { useProTable } from "@/components/datatable/hook/useProTable";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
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
import { Ban, Check, Eye, Plus, X } from "lucide-react";
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import {
  roleAccessRequestApi,
  type RoleAccessOption,
  type RoleAccessRequestDTO,
  type RoleAccessRequestStatus,
} from "./roleAccessRequest.api";

const STATUS_OPTIONS: { label: string; value: RoleAccessRequestStatus }[] = [
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Expired", value: "EXPIRED" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Cancelled", value: "CANCELLED" },
  { label: "Revoked", value: "REVOKED" },
];

const statusStyles: Record<RoleAccessRequestStatus, string> = {
  PENDING:
    "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200",
  APPROVED:
    "border-green-300 bg-green-100 text-green-900 dark:border-green-800 dark:bg-green-950 dark:text-green-200",
  EXPIRED:
    "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  REJECTED:
    "border-red-300 bg-red-100 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200",
  CANCELLED:
    "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
  REVOKED:
    "border-violet-300 bg-violet-100 text-violet-900 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-200",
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

function buildRequestSchema(roles: RoleAccessOption[]): EntitySchema {
  return {
    entityName: "role-access-request",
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
        name: "requesterName",
        label: "Requester",
        type: "text",
        sortable: false,
        width: 190,
        minWidth: 160,
        renderCell: (value, row) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{String(value ?? "—")}</p>
            <p className="truncate text-xs text-muted-foreground">
              {String(row.requesterEmail ?? "—")}
            </p>
          </div>
        ),
      },
      {
        name: "roleId",
        label: "Requested Role",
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
        name: "reason",
        label: "Reason",
        type: "text",
        sortable: false,
        width: 260,
        minWidth: 190,
        renderCell: (value) => {
          const reason = String(value ?? "—");
          return (
            <TooltipWrapper content={reason}>
              <span className="block max-w-[240px] truncate">{reason}</span>
            </TooltipWrapper>
          );
        },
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
        width: 125,
        minWidth: 110,
        renderCell: (value) => {
          const status = String(value ?? "PENDING") as RoleAccessRequestStatus;
          return (
            <Badge
              variant="outline"
              className={statusStyles[status] ?? statusStyles.PENDING}
            >
              {status.charAt(0) + status.slice(1).toLowerCase()}
            </Badge>
          );
        },
      },
      {
        name: "createdAt",
        label: "Created At",
        type: "datetime",
        sortable: true,
        width: 220,
        minWidth: 210,
        renderCell: (value) => (
          <span className="whitespace-nowrap tabular-nums">
            {formatDateTime(value)}
          </span>
        ),
      },
      {
        name: "durationDays",
        label: "Duration (Days)",
        type: "number",
        sortable: true,
        width: 140,
        minWidth: 120,
        renderCell: (value) => value == null ? "—" : `${String(value)} days`,
      },
      {
        name: "expiresAt",
        label: "Expires At",
        type: "datetime",
        sortable: true,
        width: 210,
        minWidth: 190,
        renderCell: (value) => (
          <span className="whitespace-nowrap tabular-nums">{formatDateTime(value)}</span>
        ),
      },
    ],
  };
}

type ReviewAction = "approve" | "reject";

export default function RoleAccessRequestsPage() {
  const { activeRole, user } = usePermissions();
  const normalizedRole = normalizeRole(activeRole);
  const isAdmin =
    normalizedRole === ADMIN_ROLE || normalizedRole === "SYSTEM_ADMIN";
  const [requestDrawerOpen, setRequestDrawerOpen] = useState(false);
  const [requestedRoleId, setRequestedRoleId] = useState("");
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [reasonLimitAttempted, setReasonLimitAttempted] = useState(false);
  const [viewingRequest, setViewingRequest] =
    useState<RoleAccessRequestDTO | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    request: RoleAccessRequestDTO;
    action: ReviewAction;
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [reviewNoteError, setReviewNoteError] = useState("");
  const [reviewNoteLimitAttempted, setReviewNoteLimitAttempted] = useState(false);
  const [durationDays, setDurationDays] = useState("30");
  const [durationError, setDurationError] = useState("");

  const rolesQuery = useQuery({
    queryKey: ["role-access-request", "roles"],
    queryFn: roleAccessRequestApi.getRoles,
    staleTime: 5 * 60 * 1000,
  });
  const availableRolesQuery = useQuery({
    queryKey: ["role-access-request", "available-roles"],
    queryFn: roleAccessRequestApi.getAvailableRoles,
    enabled: requestDrawerOpen,
    staleTime: 60 * 1000,
  });

  const schema = useMemo(
    () => buildRequestSchema(rolesQuery.data ?? []),
    [rolesQuery.data],
  );
  const table = useProTable(roleAccessRequestApi, schema, {
    queryKeyRoot: "role-access-requests",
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
      roleAccessRequestApi.create(Number(requestedRoleId), reason.trim()),
    onSuccess: () => {
      toast.success("Role access request submitted.");
      setRequestDrawerOpen(false);
      setRequestedRoleId("");
      setReason("");
      setReasonError("");
      setReasonLimitAttempted(false);
      void table.refetch();
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Unable to submit the request.")),
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      requestId,
      action,
      note,
    }: {
      requestId: number;
      action: ReviewAction;
      note: string;
    }) =>
      action === "approve"
        ? roleAccessRequestApi.approve(requestId, Number(durationDays), note)
        : roleAccessRequestApi.reject(requestId, note),
    onSuccess: (_response, variables) => {
      toast.success(
        variables.action === "approve"
          ? "Role access request approved."
          : "Role access request rejected.",
      );
      setReviewTarget(null);
      setReviewNote("");
      setReviewNoteError("");
      setReviewNoteLimitAttempted(false);
      void table.refetch();
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Unable to review the request.")),
  });

  const cancelMutation = useMutation({
    mutationFn: roleAccessRequestApi.cancel,
    onSuccess: () => {
      toast.success("Role access request cancelled.");
      void table.refetch();
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Unable to cancel the request.")),
  });

  const openReview = (
    request: RoleAccessRequestDTO,
    action: ReviewAction,
  ) => {
    setReviewTarget({ request, action });
    setReviewNote("");
    setReviewNoteError("");
    setReviewNoteLimitAttempted(false);
    setDurationDays("30");
    setDurationError("");
  };

  const submitCreateRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (reasonLimitAttempted) {
      return;
    }
    if (!requestedRoleId) {
      setReasonError("Select a role to request.");
      return;
    }
    if (!reason.trim()) {
      setReasonError("Reason is required.");
      return;
    }
    setReasonError("");
    createMutation.mutate();
  };

  const submitReview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!reviewTarget) return;
    if (reviewNoteLimitAttempted) return;
    const parsedDuration = Number(durationDays);
    if (reviewTarget.action === "approve" &&
      (!Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 365)) {
      setDurationError("Duration must be a whole number from 1 to 365 days.");
      return;
    }
    const trimmedNote = reviewNote.trim();
    if (reviewTarget.action === "reject" && !trimmedNote) {
      setReviewNoteError("A review note is required to reject a request.");
      return;
    }
    reviewMutation.mutate({
      requestId: reviewTarget.request.id,
      action: reviewTarget.action,
      note: trimmedNote,
    });
  };

  const currentEmail = user.email.trim().toLowerCase();
  const numericDuration = Number(durationDays);
  const expirationPreview = Number.isInteger(numericDuration) && numericDuration >= 1 && numericDuration <= 365
    ? formatDateTime(new Date(Date.now() + numericDuration * 24 * 60 * 60 * 1000).toISOString())
    : null;

  return (
    <MainLayout pathName={{ "role-requests": "Access Requests" }}>
      <div className="flex h-full w-full min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Role Access Requests</h1>
            <p className="text-sm text-muted-foreground">
              Request access to an active role and track its review status.
            </p>
          </div>
          <Button type="button" onClick={() => setRequestDrawerOpen(true)}>
            <Plus />
            Request Role
          </Button>
        </div>

        <ProTable<RoleAccessRequestDTO>
          table={tableWithResetFilters}
          mode="default"
          hideCreate
          selectable={false}
          showIndex={false}
          headerActions={null}
          actionsColumnWidth={isAdmin ? 270 : 150}
          renderRowActions={(request) => (
            <div className="flex flex-wrap items-center gap-1">
              <ActionButton
                onClick={() => setViewingRequest(request)}
                tooltip="View"
                icon={<Eye size={14} />}
              />
              {request.status === "PENDING" && isAdmin && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 border-green-300 px-2 text-green-700 hover:bg-green-50 hover:text-green-800"
                    onClick={() => openReview(request, "approve")}
                  >
                    <Check />
                    Approve
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 border-red-300 px-2 text-red-700 hover:bg-red-50 hover:text-red-800"
                    onClick={() => openReview(request, "reject")}
                  >
                    <X />
                    Reject
                  </Button>
                </>
              )}
              {request.status === "PENDING" &&
                request.requesterEmail.trim().toLowerCase() === currentEmail && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2"
                    disabled={cancelMutation.isPending}
                    onClick={() => cancelMutation.mutate(request.id)}
                  >
                    <Ban />
                    Cancel
                  </Button>
                )}
            </div>
          )}
        />
      </div>

      <Sheet
        open={requestDrawerOpen}
        onOpenChange={(open) => {
          setRequestDrawerOpen(open);
          if (!open) {
            setReasonError("");
            setRequestedRoleId("");
            setReason("");
            setReasonLimitAttempted(false);
          }
        }}
      >
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
          <SheetHeader className="border-b">
            <SheetTitle>Request Role</SheetTitle>
            <SheetDescription>
              Select an active role and explain why you need access.
            </SheetDescription>
          </SheetHeader>
          <form
            onSubmit={submitCreateRequest}
            className="flex min-h-0 flex-1 flex-col"
            noValidate
          >
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="requested-role">
                  Role <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={requestedRoleId}
                  onValueChange={(value) => {
                    setRequestedRoleId(value);
                    setReasonError("");
                  }}
                  disabled={
                    availableRolesQuery.isPending ||
                    (availableRolesQuery.data?.length ?? 0) === 0
                  }
                >
                  <SelectTrigger id="requested-role" className="w-full">
                    <SelectValue placeholder="Select an active role" />
                  </SelectTrigger>
                  <SelectContent>
                    {(availableRolesQuery.data ?? []).map((role) => (
                      <SelectItem key={role.id} value={String(role.id)}>
                        {role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {availableRolesQuery.isError && (
                  <p className="text-sm text-destructive">
                    Unable to load active roles.{" "}
                    <button
                      type="button"
                      className="underline"
                      onClick={() => void availableRolesQuery.refetch()}
                    >
                      Try again
                    </button>
                  </p>
                )}
                {availableRolesQuery.isSuccess &&
                  availableRolesQuery.data.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      There are no active roles available to request.
                    </p>
                  )}
              </div>
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="role-request-reason">
                    Reason <span className="text-destructive">*</span>
                  </Label>
                  <span className={`text-xs tabular-nums ${reasonLimitAttempted ? "text-destructive" : "text-muted-foreground"}`}>
                    {reason.length} / 1000
                  </span>
                </div>
                <RbacTextarea
                  id="role-request-reason"
                  value={reason}
                  characterLimit={1000}
                  onLimitAttempt={setReasonLimitAttempted}
                  onValueClamp={setReason}
                  placeholder="Explain why you need this role."
                  aria-invalid={Boolean(reasonError) || reasonLimitAttempted}
                  className={`w-full h-28 max-h-28 min-h-28 resize-none [field-sizing:fixed] overflow-y-auto overflow-x-hidden break-words ${reasonError || reasonLimitAttempted ? "border-destructive focus-visible:ring-destructive" : ""}`}
                  onChange={(event) => {
                    setReason(event.target.value);
                    setReasonError("");
                  }}
                />
                {(reasonError || reasonLimitAttempted) && (
                  <p className="text-sm text-destructive" role="alert">{reasonLimitAttempted ? "Reason must not exceed 1,000 characters." : reasonError}</p>
                )}
              </div>
            </div>
            <SheetFooter className="border-t">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRequestDrawerOpen(false)}
                disabled={createMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  createMutation.isPending ||
                  !requestedRoleId ||
                  !reason.trim() ||
                  availableRolesQuery.isError
                }
              >
                {createMutation.isPending ? "Submitting..." : "Submit Request"}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <Sheet
        open={viewingRequest !== null}
        onOpenChange={(open) => {
          if (!open) setViewingRequest(null);
        }}
      >
        <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
          <SheetHeader className="border-b">
            <SheetTitle>Role Access Request</SheetTitle>
            <SheetDescription>
              Request #{viewingRequest?.id ?? "—"} details and review history.
            </SheetDescription>
          </SheetHeader>
          {viewingRequest && (
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
              <Detail label="Requester">
                <span className="font-medium">{viewingRequest.requesterName}</span>
                <span className="block text-sm text-muted-foreground">
                  {viewingRequest.requesterEmail}
                </span>
              </Detail>
              <Detail label="Requested Role">
                <Badge variant="secondary">{viewingRequest.roleName}</Badge>
              </Detail>
              <Detail label="Status">
                <RequestStatusBadge status={viewingRequest.status} />
              </Detail>
              <Detail label="Reason">
                <p className="whitespace-pre-wrap break-words">
                  {viewingRequest.reason}
                </p>
              </Detail>
              <Detail label="Created At">
                {formatDateTime(viewingRequest.createdAt)}
              </Detail>
              <Detail label="Reviewer">
                {viewingRequest.reviewerName ? (
                  <>
                    <span className="font-medium">
                      {viewingRequest.reviewerName}
                    </span>
                    {viewingRequest.reviewerEmail && (
                      <span className="block text-sm text-muted-foreground">
                        {viewingRequest.reviewerEmail}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="text-muted-foreground">Not reviewed</span>
                )}
              </Detail>
              <Detail label="Review Note">
                <p className="whitespace-pre-wrap break-words">
                  {viewingRequest.reviewNote || "—"}
                </p>
              </Detail>
              <Detail label="Reviewed At">
                {viewingRequest.reviewedAt
                  ? formatDateTime(viewingRequest.reviewedAt)
                  : "—"}
              </Detail>
              <Detail label="Duration">
                {viewingRequest.durationDays == null ? "—" : `${viewingRequest.durationDays} days`}
              </Detail>
              <Detail label="Expires At">
                {viewingRequest.expiresAt ? formatDateTime(viewingRequest.expiresAt) : "No expiration recorded"}
              </Detail>
            </div>
          )}
        </SheetContent>
      </Sheet>

      <Dialog
        open={reviewTarget !== null}
        onOpenChange={(open) => {
          if (!open && !reviewMutation.isPending) {
            setReviewTarget(null);
            setReviewNoteError("");
          }
        }}
      >
        <DialogContent>
          <form onSubmit={submitReview} noValidate>
            <DialogHeader>
              <DialogTitle>
                {reviewTarget?.action === "approve"
                  ? "Approve Access"
                  : "Reject Role Request"}
              </DialogTitle>
              <DialogDescription>
                {reviewTarget?.request.requesterName} requested{" "}
                {reviewTarget?.request.roleName}.
                {reviewTarget?.action === "reject"
                  ? " A review note is required."
                  : " Add an optional review note."}
              </DialogDescription>
            </DialogHeader>
            {reviewTarget?.action === "approve" && (
              <div className="grid gap-3 py-4">
                <div className="rounded-md border bg-muted/30 p-3 text-sm">
                  <p><span className="font-medium">Requester:</span> {reviewTarget.request.requesterName} ({reviewTarget.request.requesterEmail})</p>
                  <p className="mt-1"><span className="font-medium">Requested role:</span> {reviewTarget.request.roleName}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words"><span className="font-medium">Reason:</span> {reviewTarget.request.reason}</p>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="request-duration-days">Duration (Days) <span className="text-destructive">*</span></Label>
                  <Input
                    id="request-duration-days"
                    type="number"
                    min={1}
                    max={365}
                    step={1}
                    required
                    value={durationDays}
                    aria-invalid={Boolean(durationError)}
                    onChange={(event) => { setDurationDays(event.target.value); setDurationError(""); }}
                  />
                  <div className="flex flex-wrap gap-2">
                    {[1, 7, 30, 90].map((days) => (
                      <Button key={days} type="button" size="sm" variant={numericDuration === days ? "secondary" : "outline"}
                        onClick={() => { setDurationDays(String(days)); setDurationError(""); }}>
                        {days} {days === 1 ? "day" : "days"}
                      </Button>
                    ))}
                  </div>
                  {durationError && <p className="text-sm text-destructive" role="alert">{durationError}</p>}
                  {expirationPreview && <p className="text-sm font-medium" aria-live="polite">Expires on {expirationPreview}</p>}
                </div>
              </div>
            )}
            <div className="grid gap-2 py-4">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="request-review-note">
                  Review Note
                  {reviewTarget?.action === "reject" && (
                    <span className="text-destructive"> *</span>
                  )}
                </Label>
                  <span className={`text-xs tabular-nums ${reviewNoteLimitAttempted ? "text-destructive" : "text-muted-foreground"}`}>
                  {reviewNote.length} / 500
                </span>
              </div>
              <RbacTextarea
                id="request-review-note"
                value={reviewNote}
                characterLimit={500}
                onLimitAttempt={setReviewNoteLimitAttempted}
                onValueClamp={setReviewNote}
                aria-invalid={Boolean(reviewNoteError) || reviewNoteLimitAttempted}
                className={`w-full h-28 max-h-28 min-h-28 resize-none [field-sizing:fixed] overflow-y-auto overflow-x-hidden break-words ${reviewNoteError || reviewNoteLimitAttempted ? "border-destructive focus-visible:ring-destructive" : ""}`}
                onChange={(event) => {
                  setReviewNote(event.target.value);
                  setReviewNoteError("");
                }}
              />
              {(reviewNoteError || reviewNoteLimitAttempted) && (
                <p className="text-sm text-destructive" role="alert">{reviewNoteLimitAttempted ? "Review note must not exceed 500 characters." : reviewNoteError}</p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewTarget(null)}
                disabled={reviewMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={
                  reviewTarget?.action === "reject" ? "destructive" : "default"
                }
                disabled={
                  reviewMutation.isPending ||
                  reviewNoteLimitAttempted ||
                  (reviewTarget?.action === "approve" && expirationPreview === null) ||
                  (reviewTarget?.action === "reject" && !reviewNote.trim())
                }
                className={
                  reviewTarget?.action === "approve"
                    ? "bg-green-600 text-white hover:bg-green-700"
                    : ""
                }
              >
                {reviewMutation.isPending
                  ? "Saving..."
                  : reviewTarget?.action === "approve"
                    ? "Approve"
                    : "Reject"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}

function RequestStatusBadge({ status }: { status: RoleAccessRequestStatus }) {
  return (
    <Badge variant="outline" className={statusStyles[status]}>
      {status.charAt(0) + status.slice(1).toLowerCase()}
    </Badge>
  );
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="text-sm">{children}</div>
    </div>
  );
}
