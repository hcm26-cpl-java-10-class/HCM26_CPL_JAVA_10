import { formatDateNow } from "@/i18n/format";
import { certificateApi, courseApi } from "@/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  CertificateDTO,
  CertificateFilter,
  CertificateStatus,
  CertificateVerificationDTO,
} from "@/types";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Award,
  Ban,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { downloadCertificate } from "../utils/downloadCertificate";
import {
  downloadBlob,
  getFilenameFromHeader,
} from "@/components/datatable/util/dataio.utils";

const PAGE_SIZE = 10;

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  return Number.isNaN(parsed.getTime()) ? dateStr : formatDateNow(parsed);
}

function shortToken(token?: string) {
  if (!token) return "—";
  return token.length > 14 ? `${token.slice(0, 8)}…${token.slice(-4)}` : token;
}

export default function IssuedCertificatesTab() {
  const queryClient = useQueryClient();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [courseId, setCourseId] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | CertificateStatus>(
    "all"
  );
  const [issuedFrom, setIssuedFrom] = useState("");
  const [issuedTo, setIssuedTo] = useState("");
  const [page, setPage] = useState(0);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  const [selectedCertificate, setSelectedCertificate] =
    useState<CertificateDTO | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<CertificateDTO | null>(null);
  const [revokeReason, setRevokeReason] = useState("");

  const [verifyDialogOpen, setVerifyDialogOpen] = useState(false);
  const [manualTokenInput, setManualTokenInput] = useState("");
  const [activeVerifyToken, setActiveVerifyToken] = useState<string | null>(
    null
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const coursesQuery = useQuery({
    queryKey: ["certificate-management", "courses-options"],
    queryFn: async () => {
      const res = await courseApi.getPage({ page: 0, size: 500 });
      return res.content ?? [];
    },
    staleTime: 5 * 60_000,
  });

  const filterParams = {
    ...(courseId !== "all" ? { courseId: Number(courseId) } : {}),
    ...(statusFilter !== "all" ? { status: statusFilter } : {}),
    ...(issuedFrom ? { issuedFrom } : {}),
    ...(issuedTo ? { issuedTo } : {}),
  } as CertificateFilter;

  const certificatesQuery = useQuery({
    queryKey: [
      "certificates-management-list",
      page,
      PAGE_SIZE,
      debouncedSearch,
      filterParams,
    ],
    queryFn: () =>
      certificateApi.getPage(
        { page, size: PAGE_SIZE, sort: ["issuedAt,desc", "id,desc"] },
        debouncedSearch || undefined,
        filterParams
      ),
    placeholderData: keepPreviousData,
  });

  const verificationQuery = useQuery<CertificateVerificationDTO>({
    queryKey: ["certificate-admin-verify", activeVerifyToken],
    queryFn: () => certificateApi.verify(activeVerifyToken!),
    enabled: Boolean(activeVerifyToken),
    retry: false,
  });

  const selectedVerificationQuery = useQuery<CertificateVerificationDTO>({
    queryKey: [
      "certificate-detail-verify",
      selectedCertificate?.verificationToken,
    ],
    queryFn: () =>
      certificateApi.verify(selectedCertificate!.verificationToken!),
    enabled: Boolean(selectedCertificate?.verificationToken),
    retry: false,
  });

  const revokeMutation = useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) =>
      certificateApi.revoke(id, reason),
    onSuccess: (updated) => {
      toast.success("Certificate revoked.");
      setRevokeTarget(null);
      setRevokeReason("");
      if (selectedCertificate?.id === updated.id) {
        setSelectedCertificate(updated);
      }
      void queryClient.invalidateQueries({
        queryKey: ["certificates-management-list"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["certificate-detail-verify"],
      });
    },
    onError: () => {
      toast.error("Failed to revoke certificate.");
    },
  });

  const reinstateMutation = useMutation({
    mutationFn: (id: number) => certificateApi.reinstate(id),
    onSuccess: (updated) => {
      toast.success("Certificate reinstated and active again.");
      if (selectedCertificate?.id === updated.id) {
        setSelectedCertificate(updated);
      }
      void queryClient.invalidateQueries({
        queryKey: ["certificates-management-list"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["certificate-detail-verify"],
      });
    },
    onError: () => {
      toast.error("Failed to reinstate certificate.");
    },
  });

  const syncEligibleMutation = useMutation({
    mutationFn: () =>
      certificateApi.syncEligible(
        courseId !== "all" ? Number(courseId) : undefined
      ),
    onSuccess: (res) => {
      toast.success(
        `Checked ${res.checkedEnrollments} enrollment(s): ${res.newlyIssuedCount} new certificate(s) issued.`
      );
      void queryClient.invalidateQueries({
        queryKey: ["certificates-management-list"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["certificate-forecast"],
      });
    },
    onError: () => {
      toast.error("Failed to sync eligible learners.");
    },
  });

  const pageData = certificatesQuery.data;
  const rows = pageData?.content ?? [];
  const totalElements = pageData?.totalElements ?? 0;
  const totalPages = pageData?.totalPages ?? 0;
  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    courseId !== "all" ||
    statusFilter !== "all" ||
    Boolean(issuedFrom) ||
    Boolean(issuedTo);

  const handleCopyToken = async (cert: CertificateDTO) => {
    if (!cert.verificationToken) return;
    try {
      await navigator.clipboard.writeText(cert.verificationToken);
      setCopiedId(cert.id ?? null);
      toast.success("Verification token copied.");
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      toast.error("Could not copy verification token.");
    }
  };

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const res = (await certificateApi.export("EXCEL")) as unknown as {
        data?: BlobPart;
        headers?: Record<string, string>;
      };
      const filename = getFilenameFromHeader(
        res?.headers?.["content-disposition"]
      );
      const payload = res?.data ?? (res as unknown as BlobPart);
      const blob = new Blob([payload], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      downloadBlob(blob, filename || "certificates.xlsx");
      toast.success("Certificates exported.");
    } catch {
      toast.error("Failed to export certificates.");
    } finally {
      setExporting(false);
    }
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setCourseId("all");
    setStatusFilter("all");
    setIssuedFrom("");
    setIssuedTo("");
    setPage(0);
  };

  const handleVerifySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualTokenInput.trim();
    if (!cleaned) {
      toast.error("Enter a verification token to verify.");
      return;
    }
    setActiveVerifyToken(cleaned);
  };

  const openVerificationUrl = (token?: string) => {
    if (!token) return;
    window.open(
      `/verify-certificate/${encodeURIComponent(token)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const handleDownloadPdf = async (cert: CertificateDTO) => {
    if (!cert.verificationToken) return;
    const verificationUrl = `${window.location.origin}/verify-certificate/${encodeURIComponent(
      cert.verificationToken
    )}`;
    await downloadCertificate({
      studentName: cert.userFullName || "Student",
      courseName: cert.courseName || "Course",
      issuedAt: formatDate(cert.issuedAt),
      verificationUrl,
      credentialCode: cert.credentialCode,
      instructorName: cert.instructorName,
      skills: cert.skills,
      qrImageUrl: certificateApi.getQrUrl(cert.verificationToken),
    });
  };

  return (
    <div className="space-y-4">
      {/* Filter & Actions Toolbar */}
      <section className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <label
                htmlFor="cert-search"
                className="text-xs font-medium text-muted-foreground"
              >
                Search certificates
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="cert-search"
                  className="pl-9"
                  placeholder="Student, email, course, token..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="cert-course-filter"
                className="text-xs font-medium text-muted-foreground"
              >
                Course
              </label>
              <select
                id="cert-course-filter"
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={courseId}
                onChange={(e) => {
                  setCourseId(e.target.value);
                  setPage(0);
                }}
              >
                <option value="all">All courses</option>
                {(coursesQuery.data ?? []).map((course: any) => (
                  <option key={course.id} value={String(course.id)}>
                    {course.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="cert-status-filter"
                className="text-xs font-medium text-muted-foreground"
              >
                Status
              </label>
              <select
                id="cert-status-filter"
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "all" | CertificateStatus);
                  setPage(0);
                }}
              >
                <option value="all">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="REVOKED">Revoked</option>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="cert-from-date"
                className="text-xs font-medium text-muted-foreground"
              >
                Issued from
              </label>
              <Input
                id="cert-from-date"
                type="date"
                value={issuedFrom}
                onChange={(e) => {
                  setIssuedFrom(e.target.value);
                  setPage(0);
                }}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="cert-to-date"
                className="text-xs font-medium text-muted-foreground"
              >
                Issued to
              </label>
              <Input
                id="cert-to-date"
                type="date"
                value={issuedTo}
                onChange={(e) => {
                  setIssuedTo(e.target.value);
                  setPage(0);
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <div>
              {hasActiveFilters && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                  className="gap-1.5"
                >
                  <X className="size-3.5" />
                  Reset Filters
                </Button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={syncEligibleMutation.isPending}
                onClick={() => syncEligibleMutation.mutate()}
                className="gap-1.5"
              >
                <Sparkles className="size-3.5" />
                {syncEligibleMutation.isPending
                  ? "Syncing..."
                  : "Sync Eligible Learners"}
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setManualTokenInput("");
                  setActiveVerifyToken(null);
                  setVerifyDialogOpen(true);
                }}
                className="gap-1.5"
              >
                <ShieldCheck className="size-4" />
                Verify Code
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={exporting}
                onClick={() => void handleExportCsv()}
                className="gap-1.5"
              >
                <FileSpreadsheet className="size-4" />
                {exporting ? "Exporting..." : "Export"}
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Issued Certificates Table */}
      <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Issued Certificates
            </h2>
            <p className="text-xs text-muted-foreground">
              Verified credentials issued after completing course lessons and
              passing assessments.
            </p>
          </div>
          <span className="rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium tabular-nums text-white dark:bg-slate-100 dark:text-slate-900">
            {totalElements.toLocaleString()} record(s)
          </span>
        </div>

        {certificatesQuery.isPending ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-lg bg-muted/70"
              />
            ))}
          </div>
        ) : certificatesQuery.isError ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-3 p-10 text-center"
          >
            <ShieldAlert className="size-8 text-muted-foreground" />
            <div>
              <p className="font-medium text-foreground">
                Unable to load issued certificates
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Please verify your connection or permissions and try again.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void certificatesQuery.refetch()}
              className="gap-1.5"
            >
              <RefreshCw className="size-3.5" />
              Retry
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-12 text-center">
            <Award className="size-9 text-muted-foreground" />
            <p className="font-medium text-foreground">No certificates found</p>
            <p className="max-w-md text-sm text-muted-foreground">
              {hasActiveFilters
                ? "No issued certificate matches your current search or filter criteria."
                : "Certificates will appear here automatically once learners complete all required lessons and pass course assessments."}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-sm">
                <thead className="border-b bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium">Student</th>
                    <th className="px-4 py-3 text-left font-medium">Course</th>
                    <th className="px-4 py-3 text-left font-medium">
                      Issue Date
                    </th>
                    <th className="px-4 py-3 text-center font-medium">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left font-medium">
                      Verification Code
                    </th>
                    <th className="px-4 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((cert) => {
                    const isRevoked = cert.status === "REVOKED";
                    return (
                      <tr
                        key={cert.id}
                        className="transition-colors hover:bg-muted/30"
                      >
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {cert.userFullName || `User #${cert.userId}`}
                          </div>
                          {cert.userEmail && (
                            <div className="text-xs text-muted-foreground">
                              {cert.userEmail}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-foreground">
                            {cert.courseName || `Course #${cert.courseId}`}
                          </div>
                          {cert.credentialCode && (
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {cert.credentialCode}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">
                          {formatDate(cert.issuedAt)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                              isRevoked
                                ? "border-slate-300 bg-muted text-muted-foreground line-through"
                                : "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                            }`}
                          >
                            {isRevoked ? "REVOKED" : "ACTIVE"}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="inline-flex items-center gap-1.5 rounded-md border bg-muted/40 px-2 py-1 font-mono text-xs text-foreground">
                            <span title={cert.verificationToken}>
                              {shortToken(cert.verificationToken)}
                            </span>
                            <button
                              type="button"
                              aria-label="Copy verification code"
                              onClick={() => void handleCopyToken(cert)}
                              className="text-muted-foreground hover:text-foreground"
                            >
                              {copiedId === cert.id ? (
                                <Check className="size-3.5" />
                              ) : (
                                <Copy className="size-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedCertificate(cert)}
                              className="h-8 gap-1 px-2.5 text-xs"
                            >
                              <Eye className="size-3.5" />
                              Detail
                            </Button>

                            {isRevoked ? (
                              <Button
                                variant="outline"
                                size="sm"
                                title="Reinstate certificate"
                                disabled={reinstateMutation.isPending}
                                onClick={() =>
                                  cert.id && reinstateMutation.mutate(cert.id)
                                }
                                className="h-8 gap-1 px-2 text-xs"
                              >
                                <RotateCcw className="size-3.5" />
                                Reinstate
                              </Button>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                title="Revoke certificate"
                                onClick={() => {
                                  setRevokeTarget(cert);
                                  setRevokeReason("");
                                }}
                                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                              >
                                <Ban className="size-3.5" />
                              </Button>
                            )}

                            <Button
                              variant="ghost"
                              size="sm"
                              title="Open public verification page"
                              onClick={() =>
                                openVerificationUrl(cert.verificationToken)
                              }
                              className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                            >
                              <ExternalLink className="size-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col items-center justify-between gap-3 border-t px-4 py-3 text-xs text-muted-foreground sm:flex-row">
              <span>
                Page {totalPages === 0 ? 0 : page + 1} of {totalPages} (
                {totalElements.toLocaleString()} total)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 0 || certificatesQuery.isFetching}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="h-8 gap-1 px-2.5"
                >
                  <ChevronLeft className="size-3.5" />
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    page + 1 >= totalPages || certificatesQuery.isFetching
                  }
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 gap-1 px-2.5"
                >
                  Next
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Certificate Detail & Live Verification Modal */}
      <Dialog
        open={Boolean(selectedCertificate)}
        onOpenChange={(open) => {
          if (!open) setSelectedCertificate(null);
        }}
      >
        <DialogContent className="flex max-h-[88vh] max-w-4xl! flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="sticky top-0 z-10 shrink-0 border-b bg-background px-6 py-4">
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Award className="size-5" />
              Certificate Details
            </DialogTitle>
            <DialogDescription>
              Credential metadata, QR code, lifecycle audit, and live
              verification status.
            </DialogDescription>
          </DialogHeader>

          {selectedCertificate && (
            <div className="min-h-0 min-w-0 flex-1 space-y-5 overflow-x-hidden overflow-y-auto px-6 py-5">
              {/* Live Verification Banner */}
              <div className="rounded-xl border bg-muted/40 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                      {selectedVerificationQuery.data?.valid ? (
                        <CheckCircle2 className="size-5" />
                      ) : (
                        <ShieldAlert className="size-5" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        {selectedVerificationQuery.isLoading
                          ? "Verifying certificate status..."
                          : selectedVerificationQuery.isError
                            ? "Verification request failed"
                            : selectedVerificationQuery.data?.valid
                              ? "Verified & Active Credential"
                              : "Certificate Revoked"}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {selectedCertificate.status === "REVOKED"
                          ? `Revoked on ${formatDate(selectedCertificate.revokedAt)}${
                              selectedCertificate.revokedBy
                                ? ` by ${selectedCertificate.revokedBy}`
                                : ""
                            }${
                              selectedCertificate.revokedReason
                                ? ` — ${selectedCertificate.revokedReason}`
                                : ""
                            }`
                          : "Public verification link and QR code are active."}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-slate-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900">
                    {selectedVerificationQuery.isLoading
                      ? "Checking"
                      : selectedVerificationQuery.data?.valid
                        ? "ACTIVE"
                        : "REVOKED"}
                  </span>
                </div>
              </div>

              {/* Detail Grid + QR Code */}
              <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border p-3.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Student
                    </p>
                    <p className="mt-1 font-semibold text-foreground">
                      {selectedCertificate.userFullName || "—"}
                    </p>
                    {selectedCertificate.userEmail && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {selectedCertificate.userEmail}
                      </p>
                    )}
                  </div>

                  <div className="rounded-lg border p-3.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Course
                    </p>
                    <p className="mt-1 font-semibold text-foreground">
                      {selectedCertificate.courseName || "—"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {selectedCertificate.credentialCode ||
                        `#${selectedCertificate.id}`}
                    </p>
                  </div>

                  <div className="rounded-lg border p-3.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Issue Date
                    </p>
                    <p className="mt-1 font-semibold tabular-nums text-foreground">
                      {formatDate(selectedCertificate.issuedAt)}
                    </p>
                  </div>

                  <div className="rounded-lg border p-3.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Instructor
                    </p>
                    <p className="mt-1 font-semibold text-foreground">
                      {selectedCertificate.instructorName || "—"}
                    </p>
                  </div>
                </div>

                {selectedCertificate.verificationToken && (
                  <div className="flex flex-col items-center justify-center rounded-lg border bg-white p-3">
                    <img
                      src={certificateApi.getQrUrl(
                        selectedCertificate.verificationToken
                      )}
                      alt="Verification QR code"
                      className="size-28"
                    />
                    <span className="mt-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-500">
                      Scan to verify
                    </span>
                  </div>
                )}
              </div>

              {/* Verification Token */}
              <div className="rounded-lg border p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Verification Token
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <code className="break-all rounded bg-muted px-2.5 py-1.5 font-mono text-xs text-foreground">
                    {selectedCertificate.verificationToken || "—"}
                  </code>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleCopyToken(selectedCertificate)}
                    className="shrink-0 gap-1.5"
                  >
                    <Copy className="size-3.5" />
                    Copy Token
                  </Button>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="sticky bottom-0 z-10 shrink-0 flex-row flex-wrap justify-between gap-2 border-t bg-background px-6 py-3.5">
            <div className="flex flex-wrap gap-2">
              {selectedCertificate?.verificationToken &&
                selectedCertificate.status !== "REVOKED" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleDownloadPdf(selectedCertificate)}
                    className="gap-1.5"
                  >
                    <Download className="size-3.5" />
                    Download PDF
                  </Button>
                )}

              {selectedCertificate?.status === "REVOKED" ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={reinstateMutation.isPending}
                  onClick={() =>
                    selectedCertificate.id &&
                    reinstateMutation.mutate(selectedCertificate.id)
                  }
                  className="gap-1.5"
                >
                  <RotateCcw className="size-3.5" />
                  Reinstate
                </Button>
              ) : selectedCertificate ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRevokeTarget(selectedCertificate);
                    setRevokeReason("");
                  }}
                  className="gap-1.5"
                >
                  <Ban className="size-3.5" />
                  Revoke
                </Button>
              ) : null}

              {selectedCertificate?.verificationToken && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    openVerificationUrl(selectedCertificate.verificationToken)
                  }
                  className="gap-1.5"
                >
                  <ExternalLink className="size-3.5" />
                  Public Page
                </Button>
              )}
            </div>
            <Button
              size="sm"
              className="bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              onClick={() => setSelectedCertificate(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Revoke Certificate Confirmation Dialog */}
      <Dialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setRevokeTarget(null);
            setRevokeReason("");
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ban className="size-5" />
              Revoke Certificate
            </DialogTitle>
            <DialogDescription>
              Revoking preserves the audit trail while marking the public
              verification link as REVOKED. You can reinstate it later if
              needed.
            </DialogDescription>
          </DialogHeader>

          {revokeTarget && (
            <div className="space-y-3 text-sm">
              <div className="rounded-lg border bg-muted/30 p-3 text-xs">
                <p className="font-semibold text-foreground">
                  {revokeTarget.userFullName}
                </p>
                <p className="text-muted-foreground">
                  {revokeTarget.courseName}
                </p>
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="revoke-reason-input"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Audit reason (required)
                </label>
                <Input
                  id="revoke-reason-input"
                  placeholder="e.g. Academic integrity violation or grading correction"
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={
                !revokeReason.trim() ||
                !revokeTarget?.id ||
                revokeMutation.isPending
              }
              className="bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              onClick={() => {
                if (revokeTarget?.id && revokeReason.trim()) {
                  revokeMutation.mutate({
                    id: revokeTarget.id,
                    reason: revokeReason.trim(),
                  });
                }
              }}
            >
              {revokeMutation.isPending ? "Revoking..." : "Confirm Revoke"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Verification Code Lookup Dialog */}
      <Dialog open={verifyDialogOpen} onOpenChange={setVerifyDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5" />
              Verify Certificate Code
            </DialogTitle>
            <DialogDescription>
              Enter a certificate UUID verification token to check authenticity
              using the live verification endpoint.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="e.g. 550e8400-e29b-41d4-a716-446655440000"
                value={manualTokenInput}
                onChange={(e) => setManualTokenInput(e.target.value)}
                className="font-mono text-xs"
              />
              <Button
                type="submit"
                className="shrink-0 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
              >
                Verify
              </Button>
            </div>

            {activeVerifyToken && (
              <div className="rounded-xl border bg-muted/40 p-4 text-sm">
                {verificationQuery.isLoading ? (
                  <p className="text-muted-foreground">
                    Verifying certificate token...
                  </p>
                ) : verificationQuery.isError ? (
                  <div className="space-y-1">
                    <p className="font-semibold text-foreground">
                      Certificate Not Found
                    </p>
                    <p className="text-xs text-muted-foreground">
                      No issued certificate matches this verification token (or
                      token format is invalid).
                    </p>
                  </div>
                ) : verificationQuery.data ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {verificationQuery.data.valid
                          ? "Certificate Verified"
                          : verificationQuery.data.status === "REVOKED"
                            ? "Certificate Revoked"
                            : "Certificate Invalid"}
                      </span>
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
                        {verificationQuery.data.valid
                          ? "VALID"
                          : verificationQuery.data.status || "INVALID"}
                      </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <dt className="text-muted-foreground">Student</dt>
                        <dd className="font-medium text-foreground">
                          {verificationQuery.data.studentName || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Course</dt>
                        <dd className="font-medium text-foreground">
                          {verificationQuery.data.courseName || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Issued Date</dt>
                        <dd className="font-medium text-foreground">
                          {formatDate(verificationQuery.data.issuedAt)}
                        </dd>
                      </div>
                      {verificationQuery.data.revokedReason && (
                        <div className="col-span-2">
                          <dt className="text-muted-foreground">
                            Revocation Reason
                          </dt>
                          <dd className="font-medium text-foreground">
                            {verificationQuery.data.revokedReason}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                ) : null}
              </div>
            )}
          </form>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setVerifyDialogOpen(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
