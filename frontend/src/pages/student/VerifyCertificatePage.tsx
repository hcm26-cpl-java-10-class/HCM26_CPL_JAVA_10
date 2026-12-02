import { getCurrentLocale } from "@/i18n/format";
import {
  Award,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  GraduationCap,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

import { certificateApi } from "@/api";
import type { CertificateVerificationDTO } from "@/types";
import {
  PLATFORM_BRAND,
  buildLinkedInCertUrl,
  downloadCertificate,
} from "../management/demo/certificate/utils/downloadCertificate";

function formatDate(date?: string | null): string {
  if (!date) return "—";

  const parsedDate = new Date(
    date.includes("T") ? date : `${date}T00:00:00`,
  );

  if (Number.isNaN(parsedDate.getTime())) return date;

  return new Intl.DateTimeFormat(getCurrentLocale(), {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsedDate);
}

export default function VerifyCertificatePage() {
  const { verificationToken } = useParams<{
    verificationToken?: string;
  }>();

  const navigate = useNavigate();

  const [lookupInput, setLookupInput] = useState(verificationToken ?? "");
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [shareError, setShareError] = useState("");

  useEffect(() => {
    setLookupInput(verificationToken ?? "");
  }, [verificationToken]);

  const certificateQuery = useQuery<CertificateVerificationDTO>({
    queryKey: ["verify-certificate", verificationToken],
    queryFn: () => certificateApi.verify(verificationToken!),
    enabled: Boolean(verificationToken),
    retry: false,
  });

  const certificate = certificateQuery.data;
  const isValid = certificate?.valid === true;
  const isRevoked = certificate?.status === "REVOKED";

  const verificationUrl =
    typeof window !== "undefined" && verificationToken
      ? `${window.location.origin}/verify-certificate/${encodeURIComponent(
          verificationToken,
        )}`
      : "";

  const qrUrl = verificationToken
    ? certificateApi.getQrUrl(verificationToken)
    : "";

  const handleLookupSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const cleaned = lookupInput.trim();
    if (!cleaned) return;

    // Accept either a full verification URL or a UUID token.
    const tokenMatch = cleaned.match(
      /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/,
    );

    const extracted = tokenMatch ? tokenMatch[0] : cleaned;

    setShareError("");
    setCopied(false);

    navigate(
      `/verify-certificate/${encodeURIComponent(extracted)}`,
    );
  };

  const handleCopyLink = async () => {
    if (!verificationUrl) return;

    setShareError("");

    try {
      await navigator.clipboard.writeText(verificationUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setShareError(
        "Unable to copy the link. Please copy the URL manually.",
      );
    }
  };

  const handleShare = async () => {
    if (!certificate || !verificationUrl) return;

    setShareError("");

    try {
      if (navigator.share) {
        await navigator.share({
          title: `Certificate - ${certificate.courseName || "Course"}`,
          text: `Verify ${certificate.studentName || "student"}'s ${
            PLATFORM_BRAND.name
          } certificate for ${certificate.courseName || "this course"}.`,
          url: verificationUrl,
        });
      } else {
        await handleCopyLink();
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return;
      }

      await handleCopyLink();
    }
  };

  const handleDownload = async () => {
    if (!certificate || !isValid) return;

    setShareError("");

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
      setShareError("Unable to generate the certificate PDF. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const linkedInUrl = certificate
    ? buildLinkedInCertUrl({
        courseName: certificate.courseName || "Course",
        issuedAt: certificate.issuedAt,
        credentialId:
          certificate.credentialCode ||
          certificate.verificationToken ||
          verificationToken ||
          "",
        verificationUrl,
      })
    : "";

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      {/* Brand header - original blue/indigo design */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <a
            href="/"
            className="flex min-w-0 items-center gap-3"
            aria-label={`${PLATFORM_BRAND.name} home`}
          >
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-700 text-sm font-bold text-white shadow-sm">
              {PLATFORM_BRAND.shortCode}
            </div>

            <div className="min-w-0">
              <p className="truncate text-base font-bold text-slate-900 sm:text-lg">
                {PLATFORM_BRAND.name}
              </p>
              <p className="text-xs text-slate-500">
                {PLATFORM_BRAND.tagline}
              </p>
            </div>
          </a>

          <div className="hidden items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-800 sm:flex">
            <ShieldCheck className="size-4" />
            Certificate Verification
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {/* Page title */}
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-500">
            <ShieldCheck className="size-4 text-blue-700" />
            <span>{PLATFORM_BRAND.name}</span>
            <span>/</span>
            <span>Certificate Verification</span>
          </div>

          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Certificate Verification
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Verify the authenticity of a certificate and review its official
            details. No sign-in is required.
          </p>
        </div>

        {/* Public verification lookup */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <h2 className="font-semibold text-slate-900">
                Verify a certificate
              </h2>
              <p className="mt-1 text-sm leading-5 text-slate-500">
                Enter a verification code or paste the full certificate URL.
              </p>
            </div>

            <form
              onSubmit={handleLookupSubmit}
              className="flex w-full gap-2 lg:max-w-xl"
            >
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />

                <input
                  type="text"
                  aria-label="Certificate verification code"
                  placeholder="Enter UUID token or verification URL..."
                  value={lookupInput}
                  onChange={(event) => setLookupInput(event.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 font-mono text-xs text-slate-900 outline-none transition placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <button
                type="submit"
                disabled={!lookupInput.trim()}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-700 px-5 text-sm font-semibold text-white transition hover:bg-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Search className="size-4" />
                Verify
              </button>
            </form>
          </div>
        </section>

        {/* State 1: No token */}
        {!verificationToken ? (
          <div className="rounded-xl border border-dashed border-blue-200 bg-white p-10 text-center shadow-sm sm:p-12">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-blue-50">
              <ShieldCheck className="size-7 text-blue-700" />
            </div>

            <h2 className="mt-4 text-lg font-semibold text-slate-900">
              Ready to verify a certificate
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
              Enter the verification code printed on a {PLATFORM_BRAND.name}{" "}
              certificate or scan its QR code to view the official credential
              details.
            </p>
          </div>
        ) : certificateQuery.isPending ? (
          /* State 2: Loading */
          <div className="flex min-h-72 flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-10 shadow-sm">
            <div className="size-9 animate-spin rounded-full border-4 border-blue-200 border-t-blue-700" />
            <p className="text-sm text-slate-500">
              Verifying certificate...
            </p>
          </div>
        ) : certificateQuery.isError || !certificate ? (
          /* State 3: Certificate not found */
          <div className="rounded-xl border border-red-200 bg-white p-8 text-center shadow-sm sm:p-10">
            <XCircle className="mx-auto size-12 text-red-500" />

            <h2 className="mt-4 text-xl font-bold text-slate-900">
              Certificate not found
            </h2>

            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
              We could not find a certificate matching this verification
              token. Please check the code and try again.
            </p>

            <p className="mt-3 break-all font-mono text-xs text-slate-500">
              {verificationToken}
            </p>
          </div>
        ) : (
          /* State 4: Certificate found */
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
            {/* LEFT: Verification information */}
            <aside className="order-2 min-w-0 space-y-4 lg:order-1">
              {/* Verification status and certificate details */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start gap-3">
                  {isValid ? (
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-emerald-100">
                      <CheckCircle2 className="size-6 text-emerald-600" />
                    </div>
                  ) : isRevoked ? (
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-amber-100">
                      <ShieldAlert className="size-6 text-amber-600" />
                    </div>
                  ) : (
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-red-100">
                      <XCircle className="size-6 text-red-600" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <span
                      className={`inline-flex rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        isValid
                          ? "bg-emerald-100 text-emerald-700"
                          : isRevoked
                            ? "bg-amber-100 text-amber-700"
                            : "bg-red-100 text-red-700"
                      }`}
                    >
                      {isValid
                        ? "VERIFIED"
                        : isRevoked
                          ? "REVOKED"
                          : "INVALID"}
                    </span>

                    <h2
                      className={`mt-1.5 font-semibold ${
                        isValid
                          ? "text-emerald-700"
                          : isRevoked
                            ? "text-amber-700"
                            : "text-red-700"
                      }`}
                    >
                      {isValid
                        ? "Certificate is valid"
                        : isRevoked
                          ? "Certificate has been revoked"
                          : "Certificate is invalid"}
                    </h2>

                    <p className="mt-1 text-sm leading-5 text-slate-500">
                      {isValid
                        ? `This certificate has been successfully verified by ${PLATFORM_BRAND.name}.`
                        : isRevoked
                          ? `This certificate was revoked on ${formatDate(
                              certificate.revokedAt,
                            )}${
                              certificate.revokedReason
                                ? `. Reason: ${certificate.revokedReason}`
                                : "."
                            }`
                          : "The authenticity of this certificate could not be confirmed."}
                    </p>
                  </div>
                </div>

                <div className="my-5 border-t border-slate-100" />

                <div className="space-y-5">
                  {/* Student */}
                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50">
                      <GraduationCap className="size-5 text-blue-700" />
                    </div>

                    <div className="min-w-0 pt-0.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Student name
                      </p>
                      <p className="mt-1 wrap-break-word font-semibold text-slate-900">
                        {certificate.studentName || "—"}
                      </p>
                    </div>
                  </div>

                  {/* Course */}
                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50">
                      <Award className="size-5 text-blue-700" />
                    </div>

                    <div className="min-w-0 pt-0.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Course name
                      </p>
                      <p className="mt-1 wrap-break-word font-semibold text-slate-900">
                        {certificate.courseName || "—"}
                      </p>
                    </div>
                  </div>

                  {/* Instructor */}
                  {certificate.instructorName && (
                    <div className="flex items-start gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50">
                        <User className="size-5 text-blue-700" />
                      </div>

                      <div className="min-w-0 pt-0.5">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          Instructor
                        </p>
                        <p className="mt-1 wrap-break-word font-semibold text-slate-900">
                          {certificate.instructorName}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Issue date */}
                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50">
                      <CalendarDays className="size-5 text-blue-700" />
                    </div>

                    <div className="min-w-0 pt-0.5">
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Issued on
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {formatDate(certificate.issuedAt)}
                      </p>
                    </div>
                  </div>

                  {/* Course duration */}
                  {certificate.totalDurationMinutes ? (
                    <div className="flex items-start gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-blue-50">
                        <Clock className="size-5 text-blue-700" />
                      </div>

                      <div className="min-w-0 pt-0.5">
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                          Course length
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {(certificate.totalDurationMinutes / 60).toFixed(1)}{" "}
                          hour(s)
                        </p>
                      </div>
                    </div>
                  ) : null}

                  {/* Credential ID */}
                  {certificate.credentialCode && (
                    <div className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-700">
                        Credential ID
                      </p>
                      <p className="mt-1 break-all font-mono text-xs font-semibold text-slate-800">
                        {certificate.credentialCode}
                      </p>
                    </div>
                  )}

                  {/* Skills */}
                  {certificate.skills && certificate.skills.length > 0 && (
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Skills verified
                      </p>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {certificate.skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded border border-blue-100 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>

              {/* Certificate actions */}
              <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-slate-900">
                  Certificate actions
                </h2>

                <p className="mt-1 text-sm leading-5 text-slate-500">
                  Share this verification link or download a PDF copy of the
                  certificate.
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3">
                  <button
                    type="button"
                    onClick={() => void handleShare()}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                  >
                    <Share2 className="size-4" />
                    Share certificate
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDownload()}
                    disabled={!isValid || downloading}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="size-4" />
                    {downloading ? "Generating PDF..." : "Download PDF"}
                  </button>

                  {isValid && (
                    <a
                      href={linkedInUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-800 transition hover:bg-blue-100 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                    >
                      <ExternalLink className="size-4" />
                      Add to LinkedIn
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                  >
                    {copied ? (
                      <Check className="size-4 text-emerald-600" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                    {copied ? "Link copied" : "Copy verification link"}
                  </button>
                </div>

                {shareError && (
                  <p role="alert" className="mt-3 text-xs leading-5 text-red-600">
                    {shareError}
                  </p>
                )}

                {!isValid && (
                  <p className="mt-3 text-xs leading-5 text-slate-500">
                    PDF download and LinkedIn sharing are unavailable because
                    this certificate is not currently valid.
                  </p>
                )}
              </section>
            </aside>

            {/* RIGHT: Certificate preview */}
            <section className="order-1 min-w-0 space-y-4 lg:order-2">
              <div className="certificate-print-area relative overflow-hidden border border-blue-200 bg-white text-slate-900 shadow-lg">
                {/* Revoked watermark */}
                {isRevoked && (
                  <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-white/60">
                    <span className="-rotate-12 rounded-lg border-4 border-red-600 bg-white px-6 py-2 text-2xl font-black tracking-widest text-red-600 sm:text-3xl">
                      REVOKED
                    </span>
                  </div>
                )}

                <div className="relative aspect-[1.414/1] min-h-90 overflow-hidden p-5 sm:p-8 lg:p-10">
                  {/* Decorative background - original design */}
                  <div className="pointer-events-none absolute left-0 top-0 size-24 bg-linear-to-br from-blue-100 to-transparent" />
                  <div className="pointer-events-none absolute bottom-0 right-0 size-40 bg-linear-to-tl from-blue-100 to-transparent" />
                  <div className="pointer-events-none absolute bottom-8 right-8 size-44 rounded-full border border-blue-100/80" />
                  <div className="pointer-events-none absolute bottom-12 right-12 size-36 rounded-full border border-blue-100/80" />

                  <div className="relative flex h-full flex-col">
                    {/* Certificate brand */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-700 text-xs font-bold text-white sm:size-11 sm:text-sm">
                          {PLATFORM_BRAND.shortCode}
                        </div>

                        <div className="min-w-0">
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

                    {/* Certificate ribbon */}
                    <div className="absolute right-0 top-14 hidden w-20 flex-col items-center bg-blue-700 px-2 py-5 text-center text-white sm:flex lg:right-3 lg:top-16 lg:w-24">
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
                    <div className="mt-8 max-w-[88%] sm:mt-10 sm:max-w-[78%]">
                      <p className="text-xl font-medium leading-tight tracking-wide text-indigo-800 sm:text-3xl lg:text-4xl">
                        Certificate of Completion
                      </p>

                      <p className="mt-4 text-xs text-slate-500 sm:text-sm">
                        This certifies that
                      </p>

                      <h2 className="mt-2 wrap-break-word text-lg font-bold leading-tight text-slate-900 sm:text-2xl lg:text-3xl">
                        {certificate.studentName || "Student"}
                      </h2>

                      <p className="mt-3 text-xs leading-5 text-slate-600 sm:text-sm">
                        has successfully completed the course
                      </p>

                      <h3 className="mt-2 wrap-break-word text-sm font-bold leading-snug text-blue-700 sm:text-lg lg:text-xl">
                        {certificate.courseName || "Course"}
                      </h3>
                    </div>

                    {/* Certificate footer */}
                    <div className="relative mt-auto grid gap-3 border-t border-blue-100 pt-4 sm:mt-6 sm:grid-cols-[1fr_auto] sm:items-end sm:gap-4 sm:pt-5">
                      <div className="flex min-w-0 flex-wrap items-start gap-x-5 gap-y-3">
                        {/* Issue date */}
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

                        {/* Instructor */}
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

                        {/* Verification URL */}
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

                      {/* QR code */}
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

              {/* Verification note */}
              <div className="flex items-start gap-2 rounded-lg border border-blue-100 bg-blue-50/70 p-3">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-blue-700" />

                <p className="text-xs leading-5 text-slate-600">
                  This certificate can be verified publicly through{" "}
                  {PLATFORM_BRAND.name} using its unique verification link or
                  QR code.
                </p>
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
