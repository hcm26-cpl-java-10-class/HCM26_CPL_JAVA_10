import { formatDateNow } from "@/i18n/format";
import { certificateApi, courseApi, userApi } from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/usePermissions";
import {
  auditableFieldsSchema,
  type CertificateDTO,
  type EntityConfig,
  type EntitySchema,
  type FieldSchema,
  type StudentCertificateProgressItem,
} from "@/types";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Search,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import CertificateManagement from "./components/CertificateManagement";
import {
  PLATFORM_BRAND,
  buildLinkedInCertUrl,
  downloadCertificate,
} from "./utils/downloadCertificate";

const certificateSchema: EntitySchema = {
  entityName: "certificate",
  idField: "id",
  fields: [
    {
      name: "userFullName",
      label: "Student",
      type: "text",
      sortable: true,
      editable: false,
    },
    {
      name: "courseName",
      label: "Course",
      type: "text",
      sortable: true,
      editable: false,
    },
    {
      name: "issuedAt",
      label: "Issue Date",
      type: "text",
      sortable: true,
      editable: false,
    },
    {
      name: "userId",
      label: "Student",
      hint: "Select the student who receives the certificate",
      type: "relation",
      sortable: false,
      visible: false,
      validation: { required: true, requiredMessage: "User is required" },
      relation: {
        api: userApi,
        valueField: "id",
        labelField: "email",
      },
    },
    {
      name: "courseId",
      label: "Course",
      hint: "Select the completed course",
      type: "relation",
      sortable: false,
      visible: false,
      validation: { required: true, requiredMessage: "Course is required" },
      relation: {
        api: courseApi,
        valueField: "id",
        labelField: "name",
      },
    },
    ...(auditableFieldsSchema as FieldSchema[]),
  ],
};

export const entityConfig: EntityConfig = {
  name: "Certificates",
  path: "/certificates",
  api: certificateApi,
  schema: certificateSchema,
};

export default function CertificateManagementPage() {
  const { activeRole } = usePermissions();

  if (activeRole?.toUpperCase() !== "STUDENT") {
    return <CertificateManagement />;
  }

  return <StudentCertificateHub />;
}

function StudentCertificateHub() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"earned" | "in-progress">("earned");
  const [search, setSearch] = useState("");
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const certificatesQuery = useQuery({
    queryKey: ["student-certificates"],
    queryFn: () => certificateApi.getMyCertificates(),
  });

  const progressQuery = useQuery({
    queryKey: ["student-certificate-progress"],
    queryFn: () => certificateApi.getMyProgress(),
  });

  const allCertificates = certificatesQuery.data ?? [];
  const allProgress = progressQuery.data ?? [];

  const normalizedSearch = search.trim().toLowerCase();
  const certificates = normalizedSearch
    ? allCertificates.filter((item) => {
        const course = (item.courseName ?? "").toLowerCase();
        const token = (item.verificationToken ?? "").toLowerCase();
        const code = (item.credentialCode ?? "").toLowerCase();
        return (
          course.includes(normalizedSearch) ||
          token.includes(normalizedSearch) ||
          code.includes(normalizedSearch)
        );
      })
    : allCertificates;

  const inProgressItems = normalizedSearch
    ? allProgress.filter((item) =>
        (item.courseName ?? "").toLowerCase().includes(normalizedSearch)
      )
    : allProgress;

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return "N/A";
    const d = new Date(`${dateStr}T00:00:00`);
    return Number.isNaN(d.getTime()) ? dateStr : formatDateNow(d);
  };

  const handleQuickDownload = async (item: CertificateDTO) => {
    if (!item.verificationToken) return;
    try {
      setDownloadingId(item.id ?? null);
      const verificationUrl = `${window.location.origin}/verify-certificate/${encodeURIComponent(
        item.verificationToken
      )}`;
      await downloadCertificate({
        studentName: item.userFullName || "Student",
        courseName: item.courseName || "Course",
        issuedAt: formatDate(item.issuedAt),
        verificationUrl,
        credentialCode: item.credentialCode,
        instructorName: item.instructorName,
        skills: item.skills,
        qrImageUrl: certificateApi.getQrUrl(item.verificationToken),
      });
    } catch {
      toast.error("Failed to generate certificate PDF.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <MainLayout dense pathName={{ certificates: "My Certificates" }}>
      <div className="mx-auto w-full max-w-7xl space-y-5">
        {/* Monochrome Academic Banner */}
        <section className="relative overflow-hidden rounded-2xl border bg-slate-950 px-6 py-7 text-white sm:px-9">
          <div className="relative max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
              <ShieldCheck className="size-3.5" />
              {PLATFORM_BRAND.name} · Academic Credentials
            </span>
            <h1 className="mt-4 text-2xl font-bold tracking-tight sm:text-4xl">
              My Certificates &amp; Progress
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-6 text-slate-300">
              Download verified certificates, share credentials on LinkedIn, or
              track remaining requirements for courses in progress.
            </p>
            <div className="mt-5 flex flex-wrap gap-5 text-xs font-medium text-slate-200">
              <span className="inline-flex items-center gap-2">
                <Award className="size-4" />
                {allCertificates.length} earned certificate(s)
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock className="size-4" />
                {allProgress.length} course(s) in progress
              </span>
            </div>
          </div>
          <Award className="pointer-events-none absolute -bottom-4 right-8 hidden size-36 text-white/5 sm:block" />
        </section>

        {/* Tabs & Search */}
        <div className="flex flex-col gap-3 border-b pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" className="flex flex-wrap gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "earned"}
              onClick={() => setActiveTab("earned")}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
                activeTab === "earned"
                  ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Award className="size-4" />
              Earned Certificates ({allCertificates.length})
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "in-progress"}
              onClick={() => setActiveTab("in-progress")}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
                activeTab === "in-progress"
                  ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <BookOpen className="size-4" />
              In Progress ({allProgress.length})
            </button>
          </div>

          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Search certificates"
              className="pl-9"
              placeholder="Search course or credential ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Tab 1: Earned Certificates */}
        {activeTab === "earned" ? (
          certificatesQuery.isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-72 animate-pulse rounded-2xl border bg-muted/60"
                />
              ))}
            </div>
          ) : certificatesQuery.isError ? (
            <div
              role="alert"
              className="space-y-3 rounded-2xl border p-6 text-center"
            >
              <p className="text-sm font-medium text-foreground">
                Could not load your certificates. Please try again.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void certificatesQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : certificates.length === 0 ? (
            <div className="rounded-2xl border border-dashed p-10 text-center">
              <Award className="mx-auto size-9 text-muted-foreground" />
              <h3 className="mt-3 font-semibold text-foreground">
                No certificates found
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {search
                  ? "No earned certificate matched your search keywords."
                  : "Complete all active lessons and pass required assessments in a course to earn your first certificate."}
              </p>
              {!search && allProgress.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => setActiveTab("in-progress")}
                >
                  View Courses in Progress
                </Button>
              )}
            </div>
          ) : (          
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {certificates.map((item) => {
                const verifyUrl = item.verificationToken
                  ? `${window.location.origin}/verify-certificate/${encodeURIComponent(
                      item.verificationToken
                    )}`
                  : "";

                const linkedInUrl = buildLinkedInCertUrl({
                  courseName: item.courseName || "Course",
                  issuedAt: item.issuedAt,
                  credentialId: item.credentialCode || item.verificationToken,
                  verificationUrl: verifyUrl,
                });

                return (
                  <article
                    key={item.id}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-300 hover:shadow-xl dark:border-slate-800 dark:bg-card"
                  >
                    {/* Certificate Preview */}
                    <div className="relative overflow-hidden g-linear-to-br from-slate-50 via-white to-blue-50 p-4 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/40">
                      {/* Decorative circles */}
                      <div className="pointer-events-none absolute -right-12 -top-12 size-40 rounded-full border border-blue-200/70 dark:border-blue-800/50" />
                      <div className="pointer-events-none absolute -right-6 -top-6 size-28 rounded-full border border-blue-200/70 dark:border-blue-800/50" />

                      <div className="relative rounded-xl border border-blue-200/80 bg-white/90 p-4 shadow-sm dark:border-blue-900 dark:bg-slate-950/80">
                        {/* Brand and status */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-700 text-sm font-bold text-white">
                              {PLATFORM_BRAND.shortCode || "RB"}
                            </div>

                            <div className="min-w-0">
                              <p className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                                {PLATFORM_BRAND.name}
                              </p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                Online Learning Platform
                              </p>
                            </div>
                          </div>

                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-400">
                            <CheckCircle2 className="size-3" />
                            Completed
                          </span>
                        </div>

                        {/* Certificate title */}
                        <div className="mt-4 space-y-2">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700 dark:text-blue-400">
                            Certificate of Completion
                          </p>

                          <h3 className="line-clamp-2 min-h-14 text-xl font-bold leading-7 tracking-tight text-slate-900 transition-colors group-hover:text-blue-700 dark:text-white dark:group-hover:text-blue-400">
                            {item.courseName || `Course #${item.courseId}`}
                          </h3>

                          <div className="h-1 w-12 rounded-full bg-blue-600" />
                        </div>

                        {/* Recipient */}
                        <div className="mt-3">
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Awarded to
                          </p>
                          <p className="mt-1 line-clamp-2 wrap-break-word text-sm font-semibold text-slate-800 dark:text-slate-100">
                            {item.userFullName || "Student"}
                          </p>
                        </div>

                        {/* Skills */}
                        {item.skills && item.skills.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {item.skills.slice(0, 3).map((skill) => (
                              <span
                                key={skill}
                                className="rounded border border-blue-100 bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                              >
                                {skill}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Issue date */}
                        <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          <Calendar className="size-4 shrink-0 text-blue-600 dark:text-blue-400" />
                          <span>
                            Issued on: {formatDate(item.issuedAt)}
                          </span>
                        </div>

                        {/* Credential code and decoration */}
                        <div className="mt-4 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
                              Academic Achievement
                            </p>
                            <p className="mt-1 truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {item.credentialCode || `CERT-${item.id}`}
                            </p>
                          </div>
                          <Award className="size-6 shrink-0 text-blue-200 dark:text-blue-800" />
                        </div>
                      </div>
                    </div>

                    {/* Card actions */}
                    <div className="mt-auto space-y-2 p-4 pt-3">
                      <Button
                        className="w-full gap-2 bg-blue-700 text-white transition-colors hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500"
                        onClick={() => {
                          if (item.verificationToken) {
                            navigate(
                              `/my-certificates/${encodeURIComponent(
                                item.verificationToken
                              )}`
                            );
                          }
                        }}
                        disabled={!item.verificationToken}
                      >
                        <Award className="size-4" />
                        View &amp; Verify Certificate
                      </Button>

                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={
                            !item.verificationToken || downloadingId === item.id
                          }
                          onClick={() => void handleQuickDownload(item)}
                          className="gap-1.5 text-xs"
                        >
                          <Download className="size-3.5" />
                          {downloadingId === item.id ? "Building..." : "PDF"}
                        </Button>

                        <Button
                          variant="outline"
                          size="sm"
                          asChild
                          className="gap-1.5 text-xs"
                        >
                          <a
                            href={linkedInUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <ExternalLink className="size-3.5" />
                            LinkedIn
                          </a>
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          /* Tab 2: In-Progress Certificate Tracker */
          <InProgressTrackerList
            items={inProgressItems}
            isLoading={progressQuery.isLoading}
            isError={progressQuery.isError}
            onRetry={() => void progressQuery.refetch()}
            onContinue={(courseId) => navigate(`/courses/${courseId}/learn`)}
          />
        )}
      </div>
    </MainLayout>
  );
}

function InProgressTrackerList({
  items,
  isLoading,
  isError,
  onRetry,
  onContinue,
}: {
  items: StudentCertificateProgressItem[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onContinue: (courseId: number) => void;
}) {
  if (isLoading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-xl border bg-muted/60"
          />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-xl border p-6 text-center">
        <p className="text-sm font-medium text-foreground">
          Could not load your in-progress certificate checklist.
        </p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed p-10 text-center">
        <BookOpen className="mx-auto size-9 text-muted-foreground" />
        <h3 className="mt-3 font-semibold text-foreground">
          No courses currently in progress
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Enroll in a course from the catalog to start working toward your next
          certificate.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {items.map((item) => (
        <article
          key={item.enrollmentId}
          className="flex flex-col justify-between rounded-2xl border bg-card p-5 shadow-sm"
        >
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-foreground">
                  {item.courseName}
                </h3>
                {item.instructorName && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Instructor: {item.instructorName}
                  </p>
                )}
              </div>
              <span className="shrink-0 rounded-md border bg-muted/50 px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                {item.progressPercent.toFixed(0)}%
              </span>
            </div>

            {/* Progress bar */}
            <div className="mt-4">
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-slate-900 transition-all dark:bg-slate-100"
                  style={{
                    width: `${Math.min(100, Math.max(0, item.progressPercent))}%`,
                  }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {item.completedLessons}/{item.totalLessons} active lessons
                  completed
                </span>
                <span>
                  Exam:{" "}
                  {item.examStatus === "NO_ASSESSMENTS"
                    ? "No required exam"
                    : item.overallExamScore !== null &&
                        item.overallExamScore !== undefined
                      ? `${item.overallExamScore.toFixed(1)}/10 (${item.examStatus})`
                      : item.examStatus.replaceAll("_", " ")}
                </span>
              </div>
            </div>

            {/* Remaining requirements checklist */}
            <div className="mt-4 rounded-xl border bg-muted/20 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {item.eligibleToIssue
                  ? "Ready for Issuance"
                  : "Remaining Requirements"}
              </p>
              {item.missingRequirements.length === 0 ? (
                <p className="mt-1.5 text-xs text-foreground">
                  All lessons and assessments are satisfied. Open the course to
                  refresh your certificate status.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                  {item.missingRequirements.map((req, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1 size-1.5 shrink-0 rounded-full bg-slate-900 dark:bg-slate-100" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="mt-4 flex justify-end">
            <Button
              size="sm"
              onClick={() => onContinue(item.courseId)}
              className="gap-1.5 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              Continue Learning
              <ArrowRight className="size-3.5" />
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}
