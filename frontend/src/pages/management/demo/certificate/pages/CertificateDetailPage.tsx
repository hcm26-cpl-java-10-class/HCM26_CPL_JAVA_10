
import { getCurrentLocale } from "@/i18n/format";
import { certificateApi } from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import type { CertificateVerificationDTO } from "@/types";
import {
  ArrowLeft,
  Award,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  GraduationCap,
  Share2,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  PLATFORM_BRAND,
  buildLinkedInCertUrl,
  downloadCertificate,
} from "../utils/downloadCertificate";

export default function CertificateDetailPage() {
  const { verificationToken } = useParams<{
    verificationToken: string;
  }>();

  const navigate = useNavigate();

  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const certificateQuery = useQuery<CertificateVerificationDTO>({
    queryKey: ["certificate-verification", verificationToken],
    queryFn: () => certificateApi.verify(verificationToken!),
    enabled: Boolean(verificationToken),
    retry: false,
  });

  const certificate = certificateQuery.data;
  const isValid = certificate?.valid === true;
  const isRevoked = certificate?.status === "REVOKED";

  const verificationUrl = certificate?.verificationToken
    ? `${window.location.origin}/verify-certificate/${encodeURIComponent(
        certificate.verificationToken,
      )}`
    : "";

  const qrUrl = certificate?.verificationToken
    ? certificateApi.getQrUrl(certificate.verificationToken)
    : "";

  const formatDate = (date?: string | null) => {
    if (!date) return "N/A";

    const parsedDate = new Date(
      date.includes("T") ? date : `${date}T00:00:00`,
    );

    if (Number.isNaN(parsedDate.getTime())) return date;

    return new Intl.DateTimeFormat(getCurrentLocale(), {
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(parsedDate);
  };

  const handleShare = async () => {
    if (!verificationUrl) return;

    try {
      if (navigator.share) {
        await navigator.share({
          title: `${certificate?.courseName ?? "Course"} Certificate`,
          text: `Verify my ${PLATFORM_BRAND.name} certificate for ${
            certificate?.courseName ?? "this course"
          }.`,
          url: verificationUrl,
        });
      } else {
        await navigator.clipboard.writeText(verificationUrl);
        setCopied(true);
        toast.success("Verification link copied.");
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;

      try {
        await navigator.clipboard.writeText(verificationUrl);
        setCopied(true);
        toast.success("Verification link copied.");
        window.setTimeout(() => setCopied(false), 2000);
      } catch {
        toast.error("Unable to copy link.");
      }
    }
  };

  const handleDownloadPdf = async () => {
    if (!certificate || !isValid) return;

    try {
      setDownloading(true);

      await downloadCertificate({
        studentName: certificate.studentName || "Student",
        courseName: certificate.courseName || "Course",
        issuedAt: formatDate(certificate.issuedAt),
        verificationUrl,
        credentialCode: certificate.credentialCode,
        instructorName: certificate.instructorName,
        skills: certificate.skills,
        qrImageUrl: qrUrl,
      });
    } catch {
      toast.error("Failed to generate certificate PDF.");
    } finally {
      setDownloading(false);
    }
  };

  const linkedInUrl = certificate
    ? buildLinkedInCertUrl({
        courseName: certificate.courseName || "Course",
        issuedAt: certificate.issuedAt,
        credentialId:
          certificate.credentialCode || certificate.verificationToken,
        verificationUrl,
      })
    : "";

  if (certificateQuery.isLoading) {
    return (
      <MainLayout dense pathName={{ certificates: "My Certificates" }}>
        <div className="mx-auto max-w-7xl space-y-4 p-4">
          <div className="h-8 w-64 animate-pulse rounded bg-muted" />
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="h-96 animate-pulse rounded-2xl bg-muted" />
            <div className="h-96 animate-pulse rounded-2xl bg-muted" />
          </div>
        </div>
      </MainLayout>
    );
  }

  if (certificateQuery.isError || !certificate) {
    return (
      <MainLayout dense pathName={{ certificates: "My Certificates" }}>
        <div className="mx-auto max-w-2xl p-8 text-center">
          <ShieldAlert className="mx-auto size-12 text-muted-foreground" />
          <h1 className="mt-4 text-2xl font-bold">
            Certificate Not Found
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            This certificate could not be found. Please check the link and try
            again.
          </p>
          <Button
            variant="outline"
            className="mt-5 gap-2"
            onClick={() => navigate("/certificates")}
          >
            <ArrowLeft className="size-4" />
            Back to Certificates
          </Button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout dense pathName={{ certificates: "My Certificates" }}>
      <div className="mx-auto max-w-7xl space-y-5 p-4 pb-10">
        {/* Page heading */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={() => navigate("/certificates")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Back to Certificates
            </button>

            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {certificate.courseName ?? "Certificate"}
            </h1>
          </div>

          {certificate.credentialCode && (
            <span className="rounded-md border bg-muted/50 px-3 py-1 font-mono text-xs font-semibold text-foreground">
              {certificate.credentialCode}
            </span>
          )}
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[0.88fr_1.32fr]">
          {/* Left: Certificate information */}
          <section className="space-y-4">
            <div className="rounded-2xl border bg-card p-5 shadow-sm">
              {/* Recipient */}
              <div className="flex items-start gap-4">
                <div className="relative flex size-16 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                  <span className="text-xl font-semibold">
                    {(certificate.studentName || "S")
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </span>

                  <span className="absolute -right-1 -top-1 flex size-6 items-center justify-center rounded-full border-2 border-card bg-white text-emerald-600 dark:bg-card">
                    {isValid ? (
                      <Check className="size-3.5" />
                    ) : (
                      <ShieldAlert className="size-3.5 text-destructive" />
                    )}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Completed by
                  </p>

                  <h2 className="mt-1 wrap-break-word text-lg font-bold">
                    {certificate.studentName || "Student"}
                  </h2>

                  <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                    <CalendarDays className="size-4 shrink-0" />
                    <span>{formatDate(certificate.issuedAt)}</span>
                  </div>
                </div>
              </div>

              {/* Course information */}
              <div className="mt-7 border-t pt-3">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Course Completed
                </p>

                <div className="mt-3 flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    <GraduationCap className="size-5" />
                  </div>

                  <div className="min-w-0">
                    <h3 className="wrap-break-word font-semibold leading-6">
                      {certificate.courseName || "Course"}
                    </h3>

                    <p className="mt-1 text-sm text-muted-foreground">
                      Certificate of Completion
                    </p>

                    {certificate.instructorName && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Instructor: {certificate.instructorName}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Additional details */}
              <div className="mt-5 grid grid-cols-2 gap-3 border-t pt-4">
                <div className="flex items-start gap-2">
                  <CalendarDays className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      Issued On
                    </p>
                    <p className="mt-1 text-sm font-medium">
                      {formatDate(certificate.issuedAt)}
                    </p>
                  </div>
                </div>

                {certificate.totalDurationMinutes ? (
                  <div className="flex items-start gap-2">
                    <Clock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        Course Length
                      </p>
                      <p className="mt-1 text-sm font-medium">
                        {(certificate.totalDurationMinutes / 60).toFixed(1)}{" "}
                        hr(s)
                      </p>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Verified skills */}
              {certificate.skills && certificate.skills.length > 0 && (
                <div className="mt-5 border-t pt-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Verified Skills
                  </p>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {certificate.skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Verification status */}
              <div
                className={`mt-5 flex items-start gap-3 rounded-xl border p-4 ${
                  isValid
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                }`}
              >
                {isValid ? (
                  <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
                ) : (
                  <ShieldAlert className="mt-0.5 size-5 shrink-0" />
                )}

                <div className="min-w-0">
                  <p className="font-semibold">
                    {isValid
                      ? "Certificate Verified"
                      : isRevoked
                        ? "Certificate Revoked"
                        : "Certificate Invalid"}
                  </p>

                  <p className="mt-1 text-xs leading-5">
                    {isValid
                      ? `This certificate has been verified by ${PLATFORM_BRAND.name}.`
                      : isRevoked
                        ? `This certificate was revoked on ${formatDate(
                            certificate.revokedAt,
                          )}${
                            certificate.revokedReason
                              ? `. Reason: ${certificate.revokedReason}`
                              : "."
                          }`
                        : "This certificate could not be verified and is not currently valid."}
                  </p>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Button
                className="gap-2 bg-blue-600 hover:bg-blue-700"
                onClick={() => void handleShare()}
                disabled={!verificationUrl}
              >
                {copied ? (
                  <Check className="size-4" />
                ) : (
                  <Share2 className="size-4" />
                )}
                {copied ? "Link Copied!" : "Share Certificate"}
              </Button>

              <Button
                variant="outline"
                className="gap-2"
                disabled={!isValid || downloading}
                onClick={() => void handleDownloadPdf()}
              >
                <Download className="size-4" />
                {downloading ? "Generating PDF..." : "Download as PDF"}
              </Button>

              {isValid && (
                <Button
                  variant="outline"
                  className="gap-2 sm:col-span-2"
                  asChild
                >
                  <a
                    href={linkedInUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink className="size-4" />
                    Add to LinkedIn Profile
                  </a>
                </Button>
              )}
            </div>
          </section>

          {/* Right: Certificate preview */}
          <section className="min-w-0 space-y-4">
            <div className="certificate-print-area relative overflow-hidden border border-blue-200 bg-white text-slate-900 shadow-lg">
              <div className="relative aspect-[1.414/1] min-h-90 overflow-hidden p-4 sm:p-4 lg:p-10">
                {/* Decorative background */}
                <div className="pointer-events-none absolute left-0 top-0 size-24 bg-linear-to-br from-blue-100 to-transparent" />
                <div className="pointer-events-none absolute bottom-0 right-0 size-40 bg-linear-to-tl from-blue-100 to-transparent" />
                <div className="pointer-events-none absolute bottom-8 right-8 size-44 rounded-full border border-blue-100/80" />
                <div className="pointer-events-none absolute bottom-12 right-12 size-36 rounded-full border border-blue-100/80" />

                <div className="relative flex h-full flex-col">
                  {/* Brand */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-700 text-xs font-bold text-white sm:size-11 sm:text-sm">
                        {PLATFORM_BRAND.shortCode}
                      </div>

                      <div>
                        <p className="text-sm font-bold sm:text-base">
                          {PLATFORM_BRAND.name}
                        </p>
                        <p className="text-[9px] text-slate-500 sm:text-xs">
                          {PLATFORM_BRAND.tagline}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[8px] font-medium uppercase tracking-widest text-blue-700 sm:text-[10px]">
                        Learning Achievement
                      </span>

                      {certificate.credentialCode && (
                        <p className="mt-1 font-mono text-[9px] text-slate-500 sm:text-[10px]">
                          {certificate.credentialCode}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Ribbon */}
                  <div className="absolute right-0 top-14 hidden w-20 flex-col items-center bg-blue-700 px-2 py-3 text-center text-white sm:flex lg:right-3 lg:top-16 lg:w-24">
                    <GraduationCap className="size-7" />
                    <span className="mt-2 text-[9px] font-semibold leading-3 tracking-wide">
                      COURSE
                      <br />
                      COMPLETION
                    </span>
                    <Award className="mt-2 size-5 text-blue-200" />
                    <div className="absolute -bottom-3 left-0 size-0 w-0 border-x-40 border-t-12 border-x-transparent border-t-blue-700 lg:border-x-48" />
                  </div>

                  {/* Main certificate text */}
                  <div className="mt-4 max-w-[88%] sm:mt-10 sm:max-w-[78%]">
                    <p className="text-xl font-medium leading-tight tracking-wide text-indigo-800 sm:text-3xl lg:text-4xl">
                      Certificate of Completion
                    </p>

                    <p className="mt-4 text-xs text-slate-500 sm:text-sm">
                      This certifies that
                    </p>

                    <h3 className="mt-2 wrap-break-word text-lg font-bold leading-tight text-slate-900 sm:text-2xl lg:text-3xl">
                      {certificate.studentName || "Student"}
                    </h3>

                    <p className="mt-3 text-xs leading-5 text-slate-600 sm:text-sm">
                      has successfully completed the course
                    </p>

                    <h4 className="mt-2 wrap-break-word text-sm font-bold leading-snug text-blue-700 sm:text-lg lg:text-xl">
                      {certificate.courseName || "Course"}
                    </h4>
                  </div>

                  {/* Footer: Issue date, verification and QR */}
                  <div className="relative mt-auto grid gap-3 border-t border-blue-100 pt-4 sm:mt-4 sm:grid-cols-[1fr_auto] sm:items-end sm:gap-3 sm:pt-5">
                    <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
                      <div className="flex items-start gap-2">
                        <CalendarDays className="mt-0.5 size-4 shrink-0 text-blue-700 sm:size-5" />
                        <div>
                          <p className="text-[9px] text-slate-500 sm:text-xs">
                            Issued on
                          </p>
                          <p className="mt-1 text-[10px] font-semibold sm:text-xs">
                            {formatDate(certificate.issuedAt)}
                          </p>
                        </div>
                      </div>

                      {certificate.instructorName && (
                        <div className="flex items-start gap-2">
                          <User className="mt-0.5 size-4 shrink-0 text-blue-700" />
                          <div>
                            <p className="text-[9px] text-slate-500 sm:text-xs">
                              Instructor
                            </p>
                            <p className="mt-1 text-[10px] font-semibold sm:text-xs">
                              {certificate.instructorName}
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="flex min-w-0 items-start gap-2">
                        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-blue-700 sm:size-5" />
                        <div className="min-w-0">
                          <p className="text-[9px] text-slate-500 sm:text-xs">
                            Verify this certificate
                          </p>
                          <a
                            href={verificationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 block break-all text-[9px] leading-4 text-blue-700 underline decoration-blue-300 underline-offset-2 sm:text-[10px]"
                          >
                            {verificationUrl}
                          </a>
                        </div>
                      </div>
                    </div>

                    {qrUrl && (
                      <div className="flex shrink-0 items-center justify-center rounded border border-blue-100 bg-white p-1">
                        <img
                          src={qrUrl}
                          alt="Certificate verification QR code"
                          className="size-14 sm:size-16"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Verification helper */}
            <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
              <span>
                Scan the QR code or open the verification link to check this
                certificate without signing in.
              </span>

              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground underline"
              >
                <Copy className="size-3" />
                Copy URL
              </button>
            </div>
          </section>
        </div>
      </div>
    </MainLayout>
  );
}
