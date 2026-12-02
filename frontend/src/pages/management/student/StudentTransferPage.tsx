import {
  studentTransferApi,
  type StudentTransferDTO,
  type StudentTransferHistoryDTO,
  type StudentTransferStatus,
  type StudentTransferValidationDTO,
} from "@/api/features/student-transfer.api";
import { studentApi } from "@/api/features/rbac/student.api";
import { departmentApi } from "@/api/features/demo/department.api";
import { clsApi } from "@/api/features/cls.api";
import { MainLayout } from "@/components/layout/MainLayout";
import { ApiErrorState } from "@/components/exam/ApiErrorState";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { TrainingClass } from "@/api/features/cls.api";
import { usePermissions } from "@/hooks/usePermissions";

const SELECT_PAGE_SIZE = 12;

interface PagedSelectOption {
  value: string;
  label: string;
}

interface PagedSelectProps {
  ariaLabel: string;
  placeholder: string;
  clearLabel?: string;
  emptyMessage?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  options: PagedSelectOption[];
  value: string;
  onChange: (value: string) => void;
  loading?: boolean;
}

function PagedSelect({
  ariaLabel,
  placeholder,
  clearLabel,
  emptyMessage,
  searchable = false,
  searchPlaceholder = "Search...",
  options,
  value,
  onChange,
  loading = false,
}: PagedSelectProps) {
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const matchingOptions = searchable && search.trim()
    ? options.filter((option) => option.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
    : options;
  const totalPages = Math.ceil(matchingOptions.length / SELECT_PAGE_SIZE);
  const safePage = Math.min(page, Math.max(totalPages - 1, 0));
  const pageOptions = matchingOptions.slice(safePage * SELECT_PAGE_SIZE, (safePage + 1) * SELECT_PAGE_SIZE);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  return (
    <div className="relative min-w-0">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={loading}
        onClick={() => setOpen((current) => !current)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-md border bg-background px-3 text-left text-sm disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className="truncate">{selected?.label ?? (loading ? "Loading..." : placeholder)}</span>
        <ChevronRight className={`size-4 shrink-0 rotate-90 transition-transform ${open ? "rotate-[270deg]" : ""}`} />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-full min-w-64 rounded-md border bg-popover text-popover-foreground shadow-lg">
          {clearLabel && (
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onClick={() => {
                onChange("");
                setSearch("");
                setPage(0);
                setOpen(false);
              }}
              className={`w-full rounded px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground ${!value ? "bg-accent" : ""}`}
            >
              {clearLabel}
            </button>
          )}
          {searchable && (
            <div className="border-b p-2">
              <Input
                type="search"
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(0);
                }}
                className="h-8"
              />
            </div>
          )}
          <div role="listbox" aria-label={ariaLabel} className="max-h-[60vh] overflow-y-auto p-1">
            {pageOptions.map((option) => (
              <button
                type="button"
                role="option"
                aria-selected={value === option.value}
                key={option.value}
                onClick={() => {
                  onChange(option.value);
                  setSearch("");
                  setPage(0);
                  setOpen(false);
                }}
                className={`w-full rounded px-2 py-1 text-left text-sm hover:bg-accent hover:text-accent-foreground ${value === option.value ? "bg-accent" : ""}`}
              >
                {option.label}
              </button>
            ))}
            {pageOptions.length === 0 && (
              <div className="px-2 py-3 text-sm text-muted-foreground">{emptyMessage ?? "No options available."}</div>
            )}
          </div>
          <div className="flex items-center justify-between border-t px-2 py-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`Previous ${ariaLabel} page`}
              disabled={safePage === 0}
              onClick={() => setPage((current) => Math.max(current - 1, 0))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="text-xs text-muted-foreground">
              Page {totalPages === 0 ? 0 : safePage + 1} of {totalPages}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label={`Next ${ariaLabel} page`}
              disabled={totalPages === 0 || safePage + 1 >= totalPages}
              onClick={() => setPage((current) => Math.min(current + 1, totalPages - 1))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

async function fetchAllPages<T>(fetchPage: (page: number) => Promise<{ content: T[]; totalPages: number }>): Promise<T[]> {
  const firstPage = await fetchPage(0);
  const remainingPages = await Promise.all(
    Array.from({ length: Math.max(firstPage.totalPages - 1, 0) }, (_, index) => fetchPage(index + 1)),
  );
  return [firstPage, ...remainingPages].flatMap((response) => response.content);
}

export default function StudentTransferPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const canDecide = hasPermission("STUDENT_TRANSFER_UPDATE");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StudentTransferStatus | "">("");
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [classId, setClassId] = useState("");
  const [detailedExplanation, setDetailedExplanation] = useState("");
  const [effectiveDate, setEffectiveDate] = useState("");
  const [selectedTransfer, setSelectedTransfer] = useState<StudentTransferDTO | null>(null);
  const [decisionComment, setDecisionComment] = useState("");
  const [validationResult, setValidationResult] = useState<StudentTransferValidationDTO | null>(null);

  const query = useQuery({
    queryKey: ["student-transfers", search, status, page],
    queryFn: () => studentTransferApi.search({ search: search || undefined, status: status || undefined, page, size: 20 }),
  });
  const studentsQuery = useQuery({
    queryKey: ["transfer-students"],
    queryFn: () => fetchAllPages((page) => studentApi.getPage({ page, size: 100 })),
  });
  const departmentsQuery = useQuery({
    queryKey: ["transfer-departments"],
    queryFn: () => fetchAllPages((page) => departmentApi.getPage({ page, size: 100 })),
  });
  const classesQuery = useQuery<TrainingClass[]>({
    queryKey: ["transfer-classes"],
    queryFn: () => clsApi.getAllClasses(),
  });
  const historyQuery = useQuery<StudentTransferHistoryDTO[]>({
    queryKey: ["student-transfer-history", selectedTransfer?.id],
    queryFn: () => studentTransferApi.history(selectedTransfer!.id),
    enabled: selectedTransfer !== null,
  });

  const closeDetails = () => {
    setSelectedTransfer(null);
    setDecisionComment("");
    setValidationResult(null);
  };
  const refreshTransfers = () => {
    void queryClient.invalidateQueries({ queryKey: ["student-transfers"] });
    if (selectedTransfer) {
      void queryClient.invalidateQueries({ queryKey: ["student-transfer-history", selectedTransfer.id] });
    }
  };
  const createMutation = useMutation({
    mutationFn: () => studentTransferApi.create({
      studentId: Number(studentId),
      newDepartmentId: departmentId ? Number(departmentId) : undefined,
      newClassId: classId ? Number(classId) : undefined,
      detailedExplanation,
      effectiveDate: effectiveDate || undefined,
    }),
    onSuccess: () => {
      toast.success("Transfer request created");
      setOpen(false);
      setStudentId("");
      setDepartmentId("");
      setClassId("");
      setDetailedExplanation("");
      setEffectiveDate("");
      refreshTransfers();
    },
    onError: (error: { response?: { data?: { message?: string } } }) => toast.error(error.response?.data?.message || "Failed to create transfer request"),
  });
  const validateMutation = useMutation({
    mutationFn: () => studentTransferApi.validate(selectedTransfer!.id),
    onSuccess: (result) => {
      setValidationResult(result);
      void queryClient.invalidateQueries({ queryKey: ["student-transfer-history", selectedTransfer?.id] });
      if (result.passed) toast.success("Transfer validation passed");
      else toast.error("Transfer validation failed. Review the checks below.");
    },
    onError: (error: { response?: { data?: { message?: string } } }) => toast.error(error.response?.data?.message || "Could not validate transfer request"),
  });
  const approveMutation = useMutation({
    mutationFn: () => studentTransferApi.approve(selectedTransfer!.id, decisionComment || undefined),
    onSuccess: () => {
      toast.success("Transfer approved");
      closeDetails();
      refreshTransfers();
    },
    onError: (error: { response?: { data?: { message?: string } } }) => {
      toast.error(error.response?.data?.message || "Không thể phê duyệt yêu cầu chuyển.");
      setValidationResult(null);
    },
  });
  const rejectMutation = useMutation({
    mutationFn: () => studentTransferApi.reject(selectedTransfer!.id, decisionComment || undefined),
    onSuccess: () => {
      toast.success("Transfer rejected");
      closeDetails();
      refreshTransfers();
    },
    onError: (error: { response?: { data?: { message?: string } } }) => toast.error(error.response?.data?.message || "Không thể từ chối yêu cầu chuyển."),
  });
  const cancelMutation = useMutation({
    mutationFn: () => studentTransferApi.cancel(selectedTransfer!.id, decisionComment || undefined),
    onSuccess: () => {
      toast.success("Transfer cancelled");
      closeDetails();
      refreshTransfers();
    },
    onError: (error: { response?: { data?: { message?: string } } }) => toast.error(error.response?.data?.message || "Could not cancel transfer request"),
  });

  const rows = query.data?.content ?? [];
  const busy = approveMutation.isPending || rejectMutation.isPending || cancelMutation.isPending;
  return (
    <MainLayout pathName={{ "student-transfers": "Student Transfers" }}>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Student Transfer Management</h1>
            <p className="text-sm text-muted-foreground">Tạo, phê duyệt và theo dõi chuyển khoa/lớp.</p>
          </div>
          <Button className="bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900" onClick={() => setOpen(true)}>
            <ArrowRightLeft className="mr-2 size-4" /> Create Transfer
          </Button>
        </div>
        <div className="grid grid-cols-1 gap-3 rounded-xl border bg-card p-4 md:grid-cols-3">
          <Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search student or class..." />
          <select value={status} onChange={(event) => { setStatus(event.target.value as StudentTransferStatus | ""); setPage(0); }} className="h-9 rounded-md border bg-background px-3 text-sm">
            <option value="">All statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
        <section className="overflow-x-auto rounded-xl border bg-card">
          {query.isError ? (
            <ApiErrorState error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Transfer</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Date</th><th className="px-4 py-3 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3"><div className="font-medium">{row.studentName}</div><div className="text-xs text-muted-foreground">{row.studentCode ?? "-"} · {row.studentEmail}</div></td>
                    <td className="px-4 py-3"><div>{row.oldDepartmentName ?? "-"} → {row.newDepartmentName ?? "-"}</div><div className="text-xs text-muted-foreground">{row.oldClassName ?? "-"} → {row.newClassName ?? "-"}</div></td>
                    <td className="px-4 py-3"><div className="max-w-56 truncate text-xs text-muted-foreground">{row.reason}</div></td>
                    <td className="px-4 py-3"><span className="inline-flex rounded bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-white dark:bg-slate-100 dark:text-slate-900">{row.status}</span></td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(row.requestDate).toLocaleString()}</td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => { setSelectedTransfer(row); setValidationResult(null); setDecisionComment(""); }}>Details / Validate</Button>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={6} className="p-10 text-center text-sm text-muted-foreground">No transfer requests found.</td></tr>}
              </tbody>
            </table>
          )}
        </section>
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Create Transfer Request</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2 md:grid-cols-2">
            <PagedSelect
              ariaLabel="Student"
              placeholder="Select student"
              value={studentId}
              onChange={setStudentId}
              loading={studentsQuery.isLoading}
              searchable
              searchPlaceholder="Search student name or ID..."
              emptyMessage={studentsQuery.isError ? "Unable to load students." : undefined}
              options={(studentsQuery.data ?? [])
                .filter((student) => student.id != null)
                .map((student) => ({
                  value: String(student.id),
                  label: `${student.firstName ?? ""} ${student.lastName ?? ""} (${student.studentCode ?? "—"})`.trim(),
                }))}
            />
            <PagedSelect
              ariaLabel="New department"
              placeholder="No department change"
              clearLabel="No department change"
              value={departmentId}
              onChange={setDepartmentId}
              loading={departmentsQuery.isLoading}
              emptyMessage={departmentsQuery.isError ? "Unable to load departments." : undefined}
              options={(departmentsQuery.data ?? [])
                .filter((department) => department.isActive !== false && department.id != null)
                .map((department) => ({
                  value: String(department.id),
                  label: department.name ?? department.code ?? `Department ${department.id}`,
                }))}
            />
            <PagedSelect
              ariaLabel="New class"
              placeholder="No class change"
              clearLabel="No class change"
              value={classId}
              onChange={setClassId}
              loading={classesQuery.isLoading}
              emptyMessage={classesQuery.isError ? "Unable to load classes." : undefined}
              options={(classesQuery.data ?? [])
                .filter((item) => item.isActive !== false && ["planning", "assigned", "active"].includes(String(item.status).toLowerCase()))
                .map((item) => ({
                  value: String(item.id),
                  label: `${item.code} - ${item.name}`,
                }))}
            />
            <Input type="date" aria-label="Effective date" value={effectiveDate} onChange={(event) => setEffectiveDate(event.target.value)} />
            <textarea required maxLength={1000} value={detailedExplanation} onChange={(event) => setDetailedExplanation(event.target.value)} className="min-h-24 rounded-md border bg-background px-3 py-2 text-sm md:col-span-2" placeholder="Detailed explanation (required)" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={!studentId || (!departmentId && !classId) || !detailedExplanation.trim() || createMutation.isPending} onClick={() => createMutation.mutate()}>Create Request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={selectedTransfer !== null} onOpenChange={(isOpen) => { if (!isOpen) closeDetails(); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>Transfer Validation & Approval History</DialogTitle></DialogHeader>
          {selectedTransfer && (
            <div className="space-y-5">
              <section className="rounded-lg border p-4 text-sm">
                <div className="font-semibold">{selectedTransfer.studentName} · {selectedTransfer.studentEmail}</div>
                <div className="mt-2 text-muted-foreground">Department: {selectedTransfer.oldDepartmentName ?? "-"} → {selectedTransfer.newDepartmentName ?? "-"}</div>
                <div className="text-muted-foreground">Class: {selectedTransfer.oldClassName ?? "-"} → {selectedTransfer.newClassName ?? "-"}</div>
                <p className="mt-2 whitespace-pre-wrap text-muted-foreground">{selectedTransfer.reason}</p>
              </section>
              {canDecide && selectedTransfer.status === "PENDING" && (
                <section className="space-y-3 rounded-lg border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">Transfer Validation</h3>
                    <Button size="sm" variant="outline" disabled={validateMutation.isPending} onClick={() => validateMutation.mutate()}>
                      {validateMutation.isPending ? "Checking..." : "Run Validation"}
                    </Button>
                  </div>
                  {validationResult && (
                    <div className="space-y-2">
                      <div className={`font-semibold ${validationResult.passed ? "text-green-700" : "text-red-700"}`}>
                        {validationResult.passed ? "Validation Passed" : "Validation Failed"}
                      </div>
                      {validationResult.checks.map((check) => (
                        <div key={check.key} className="flex gap-2 text-sm">
                          {check.passed ? <Check className="mt-0.5 size-4 text-green-600" /> : <X className="mt-0.5 size-4 text-red-600" />}
                          <span><strong>{check.label}:</strong> {check.message}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <textarea value={decisionComment} onChange={(event) => setDecisionComment(event.target.value)} className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm" placeholder="Approval/rejection comment (optional)" />
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" disabled={busy} onClick={() => cancelMutation.mutate()}>Cancel Request</Button>
                    <Button variant="outline" disabled={busy} onClick={() => rejectMutation.mutate()}><X className="mr-1 size-4" />Reject</Button>
                    <Button disabled={busy || !validationResult?.passed} onClick={() => approveMutation.mutate()}><Check className="mr-1 size-4" />Approve</Button>
                  </div>
                </section>
              )}
              <section className="space-y-3">
                <h3 className="font-semibold">Approval History</h3>
                {historyQuery.isError ? <ApiErrorState error={historyQuery.error} onRetry={() => void historyQuery.refetch()} /> : (
                  <ol className="space-y-3 border-l pl-4">
                    {(historyQuery.data ?? []).map((entry) => (
                      <li key={entry.id} className="relative">
                        <div className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-primary" />
                        <div className="font-medium">{entry.action.replaceAll("_", " ")}</div>
                        <div className="text-xs text-muted-foreground">{new Date(entry.actionDate).toLocaleString()} · {entry.actionByName ?? "System"}</div>
                        {entry.previousStatus !== undefined && <div className="text-xs text-muted-foreground">{entry.previousStatus ?? "—"} → {entry.newStatus ?? "—"}</div>}
                        {entry.comment && <div className="mt-1 whitespace-pre-wrap text-sm">{entry.comment}</div>}
                      </li>
                    ))}
                    {historyQuery.data?.length === 0 && <li className="text-sm text-muted-foreground">No history available.</li>}
                  </ol>
                )}
              </section>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={closeDetails}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}
