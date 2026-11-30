import { formatDateNow } from "@/i18n/format";
import { certificateForecastApi } from "@/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Activity,
  BellRing,
  BookOpen,
  Calendar,
  Clock,
  Cpu,
  GraduationCap,
  History,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { riskBadgeClass } from "./AtRiskLearnersTable";

interface LearnerPredictionDetailModalProps {
  enrollmentId: number | null;
  onClose: () => void;
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? dateStr : formatDateNow(parsed);
}

export default function LearnerPredictionDetailModal({
  enrollmentId,
  onClose,
}: LearnerPredictionDetailModalProps) {
  const [customMessage, setCustomMessage] = useState("");
  const [showReminderForm, setShowReminderForm] = useState(false);

  const detailQuery = useQuery({
    queryKey: ["certificate-forecast", "detail", enrollmentId],
    queryFn: () => certificateForecastApi.getLearnerDetail(enrollmentId!),
    enabled: enrollmentId !== null,
  });

  const aiQuery = useQuery({
    queryKey: ["certificate-forecast", "ai-insights", enrollmentId],
    queryFn: () => certificateForecastApi.getAiInsights(enrollmentId!),
    enabled: enrollmentId !== null,
    staleTime: 2 * 60_000,
  });

  const reminderMutation = useMutation({
    mutationFn: () =>
      certificateForecastApi.sendReminder(
        enrollmentId!,
        customMessage.trim() || undefined
      ),
    onSuccess: (res) => {
      toast.success(`In-app learning reminder sent to ${res.studentName}.`);
      setCustomMessage("");
      setShowReminderForm(false);
    },
    onError: () => {
      toast.error("Failed to send learning reminder.");
    },
  });

  const detail = detailQuery.data;
  const insight = aiQuery.data;

  return (
    <Dialog
      open={enrollmentId !== null}
      onOpenChange={(open) => {
        if (!open) {
          setShowReminderForm(false);
          setCustomMessage("");
          onClose();
        }
      }}
    >
      <DialogContent className="flex w-[calc(90vw-2rem)]! max-w-4xl! max-h-[90dvh]! flex-col gap-0 overflow-hidden p-0">
        {/* Sticky Header */}
        <DialogHeader className="sticky top-0 z-10 shrink-0 border-b bg-background px-6 py-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-lg font-semibold">
                {detail
                  ? `${detail.studentName} — Prediction Detail`
                  : "Learner Prediction Detail"}
              </DialogTitle>
              <DialogDescription className="mt-1">
                {detail
                  ? `${detail.courseName} · ${detail.studentEmail}${
                      detail.departmentName ? ` · ${detail.departmentName}` : ""
                    }`
                  : "Loading learning signals, prediction factors, and AI recommendations."}
              </DialogDescription>
            </div>
            {detail && (
              <span
                className={`rounded-md border px-2.5 py-1 text-xs ${riskBadgeClass(
                  detail.riskLevel
                )}`}
              >
                {detail.riskLevel} RISK
              </span>
            )}
          </div>
        </DialogHeader>

        {/* Scrollable Body */}
        <div className="min-h-0 min-w-0 flex-1 space-y-6 overflow-x-hidden overflow-y-auto px-6 py-5">
          {detailQuery.isLoading ? (
            <div className="space-y-4">
              <div className="h-24 animate-pulse rounded-xl bg-muted/60" />
              <div className="h-44 animate-pulse rounded-xl bg-muted/60" />
              <div className="h-44 animate-pulse rounded-xl bg-muted/60" />
            </div>
          ) : detailQuery.isError || !detail ? (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <p className="font-medium text-foreground">
                Could not load learner prediction details.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3 gap-1.5"
                onClick={() => void detailQuery.refetch()}
              >
                <RefreshCw className="size-3.5" />
                Retry
              </Button>
            </div>
          ) : (
            <>
              {/* Section 1: Prediction Engine Summary */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Cpu className="size-4 text-muted-foreground" />
                    Prediction Engine Output
                  </h3>

                  <span className="rounded border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                    Confidence: {detail.confidenceLevel}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-xl border bg-muted/20 p-3.5">
                    <p className="text-xs text-muted-foreground">
                      Completion Probability
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                      {detail.sufficientData
                        ? `${detail.completionProbability.toFixed(1)}%`
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border bg-muted/20 p-3.5">
                    <p className="text-xs text-muted-foreground">
                      Certificate Probability
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">
                      {detail.sufficientData
                        ? `${detail.certificateProbability.toFixed(1)}%`
                        : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border bg-muted/20 p-3.5">
                    <p className="text-xs text-muted-foreground">Risk Level</p>
                    <div className="mt-2">
                      <span
                        className={`inline-flex rounded-md border px-2.5 py-0.5 text-xs ${riskBadgeClass(
                          detail.riskLevel
                        )}`}
                      >
                        {detail.riskLevel}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border bg-muted/20 p-3.5">
                    <p className="text-xs text-muted-foreground">
                      Predicted Completion
                    </p>
                    <p className="mt-1.5 text-base font-semibold tabular-nums text-foreground">
                      {detail.predictedCompletionDate
                        ? formatDate(detail.predictedCompletionDate)
                        : "Insufficient pace"}
                    </p>
                  </div>
                </div>

                {/* Contributing Factors */}
                <div className="rounded-xl border p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Contributing Factors (Backend Engine)
                  </p>
                  <div className="mt-3 space-y-2">
                    {detail.factors.map((factor) => (
                      <div
                        key={factor.code}
                        className="flex flex-col justify-between gap-1 rounded-lg border bg-muted/20 px-3 py-2 text-xs sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                              factor.impact === "NEGATIVE"
                                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                                : factor.impact === "POSITIVE"
                                  ? "border bg-background text-foreground"
                                  : "bg-muted text-muted-foreground"
                            }`}
                          >
                            {factor.impact}
                          </span>
                          <span className="font-medium text-foreground">
                            {factor.label}
                          </span>
                        </div>
                        <span className="text-muted-foreground">
                          {factor.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Section 2: Learning Information & Exam Scores */}
              <section className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
                <div className="rounded-xl border p-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <BookOpen className="size-4 text-muted-foreground" />
                    Learning Information
                  </h3>
                  <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-muted/30 p-2.5">
                      <dt className="flex items-center gap-1 text-muted-foreground">
                        <Calendar className="size-3.5" /> Enrolled Date
                      </dt>
                      <dd className="mt-1 font-semibold text-foreground">
                        {formatDate(detail.enrolledAt)}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-muted/30 p-2.5">
                      <dt className="flex items-center gap-1 text-muted-foreground">
                        <Activity className="size-3.5" /> Last Activity
                      </dt>
                      <dd className="mt-1 font-semibold text-foreground">
                        {detail.lastActivityAt
                          ? `${formatDate(detail.lastActivityAt)} (${detail.daysSinceLastActivity ?? 0}d ago)`
                          : "No activity recorded"}
                      </dd>
                    </div>
                    <div className="rounded-lg bg-muted/30 p-2.5">
                      <dt className="flex items-center gap-1 text-muted-foreground">
                        <GraduationCap className="size-3.5" /> Lessons Progress
                      </dt>
                      <dd className="mt-1 font-semibold tabular-nums text-foreground">
                        {detail.completedLessons}/{detail.totalLessons} (
                        {detail.progressPercent.toFixed(1)}%) ·{" "}
                        {detail.remainingLessons} left
                      </dd>
                    </div>
                    <div className="rounded-lg bg-muted/30 p-2.5">
                      <dt className="flex items-center gap-1 text-muted-foreground">
                        <Clock className="size-3.5" /> Recorded Study Time
                      </dt>
                      <dd className="mt-1 font-semibold tabular-nums text-foreground">
                        {detail.studyHours.toFixed(1)} hr(s)
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-xl border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      Exam Performance
                    </h3>
                    <span className="rounded border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-foreground">
                      {detail.examStatus.replaceAll("_", " ")}
                      {detail.overallExamScore !== null &&
                      detail.overallExamScore !== undefined
                        ? ` · ${detail.overallExamScore.toFixed(2)}/10`
                        : ""}
                    </span>
                  </div>

                  {detail.examItems.length === 0 ? (
                    <p className="mt-4 text-xs text-muted-foreground">
                      No graded assessments are linked to this course.
                    </p>
                  ) : (
                    <div className="mt-3 max-h-40 overflow-auto rounded-lg border">
                      <table className="w-full text-xs">
                        <thead className="bg-muted/60 text-muted-foreground">
                          <tr>
                            <th className="px-2.5 py-2 text-left font-medium">
                              Assessment
                            </th>
                            <th className="px-2.5 py-2 text-right font-medium">
                              Weight
                            </th>
                            <th className="px-2.5 py-2 text-right font-medium">
                              Score
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {detail.examItems.map((exam, idx) => (
                            <tr key={`${exam.examId ?? idx}-${exam.title}`}>
                              <td className="px-2.5 py-2 font-medium text-foreground">
                                {exam.title}
                              </td>
                              <td className="px-2.5 py-2 text-right tabular-nums text-muted-foreground">
                                {exam.weightPercent !== null
                                  ? `${exam.weightPercent}%`
                                  : "—"}
                              </td>
                              <td className="px-2.5 py-2 text-right font-semibold tabular-nums text-foreground">
                                {exam.score !== null && exam.score !== undefined
                                  ? `${exam.score.toFixed(2)}/10`
                                  : "Pending"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              {/* Section 3: AI Explanation & Recommendations */}
              <section className="rounded-xl border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Sparkles className="size-4" />
                    AI Explanation & Support Recommendations
                  </h3>
                  {insight && (
                    <span className="rounded border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {insight.generatedByAi
                        ? "AI-Assisted Explanation"
                        : "Rule-Based Fallback (AI Unavailable)"}
                    </span>
                  )}
                </div>

                {aiQuery.isLoading ? (
                  <div className="mt-3 space-y-2">
                    <div className="h-12 animate-pulse rounded-lg bg-muted" />
                    <div className="h-20 animate-pulse rounded-lg bg-muted" />
                  </div>
                ) : aiQuery.isError || !insight ? (
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
                    <span>
                      AI explanation could not be loaded. Prediction metrics
                      above remain accurate.
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void aiQuery.refetch()}
                    >
                      Retry
                    </Button>
                  </div>
                ) : (
                  <div className="mt-3 space-y-4">
                    <div className="rounded-lg border bg-background p-3.5 text-sm">
                      <p className="font-medium text-foreground">
                        {insight.summary}
                      </p>
                      <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                        {insight.riskExplanation}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Recommended Admin Actions
                      </p>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {insight.recommendations.map((rec, idx) => (
                          <div
                            key={`${rec.title}-${idx}`}
                            className="rounded-lg border bg-background p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-foreground">
                                {rec.title}
                              </span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  rec.priority === "HIGH"
                                    ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                                    : "border bg-muted text-muted-foreground"
                                }`}
                              >
                                {rec.priority}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-5 text-muted-foreground">
                              {rec.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Section 4: Snapshot History (if persisted via Refresh) */}
              {detail.history.length > 0 && (
                <section className="rounded-xl border p-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <History className="size-4 text-muted-foreground" />
                    Prediction History Snapshots
                  </h3>
                  <div className="mt-3 overflow-x-auto rounded-lg border">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left font-medium">
                            Date
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Completion Prob.
                          </th>
                          <th className="px-3 py-2 text-right font-medium">
                            Certificate Prob.
                          </th>
                          <th className="px-3 py-2 text-center font-medium">
                            Risk
                          </th>
                          <th className="px-3 py-2 text-left font-medium">
                            Est. Completion
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {detail.history.map((snap) => (
                          <tr key={snap.id}>
                            <td className="px-3 py-2 tabular-nums">
                              {formatDate(snap.snapshotDate)}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {snap.completionProbability.toFixed(1)}%
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums">
                              {snap.certificateProbability.toFixed(1)}%
                            </td>
                            <td className="px-3 py-2 text-center">
                              <span
                                className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] ${riskBadgeClass(
                                  snap.riskLevel
                                )}`}
                              >
                                {snap.riskLevel}
                              </span>
                            </td>
                            <td className="px-3 py-2 tabular-nums text-muted-foreground">
                              {snap.predictedCompletionDate
                                ? formatDate(snap.predictedCompletionDate)
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* Optional In-App Reminder Composer */}
              {showReminderForm && (
                <section className="rounded-xl border bg-muted/30 p-4">
                  <p className="text-xs font-semibold text-foreground">
                    Send In-App Learning Reminder to {detail.studentName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Uses the existing platform notification service. Leave blank
                    to send a standard progress reminder.
                  </p>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <Input
                      placeholder="Optional custom support message..."
                      value={customMessage}
                      onChange={(e) => setCustomMessage(e.target.value)}
                    />
                    <Button
                      size="sm"
                      disabled={reminderMutation.isPending}
                      onClick={() => reminderMutation.mutate()}
                      className="shrink-0 gap-1.5 bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                    >
                      <Send className="size-3.5" />
                      {reminderMutation.isPending ? "Sending..." : "Send Now"}
                    </Button>
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <DialogFooter className="sticky bottom-0 z-10 shrink-0 flex-row items-center justify-between gap-2 border-t bg-background px-6 py-3.5">
          <div>
            {detail && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowReminderForm((prev) => !prev)}
                className="gap-1.5"
              >
                <BellRing className="size-3.5" />
                {showReminderForm ? "Hide Reminder" : "Send Learning Reminder"}
              </Button>
            )}
          </div>
          <Button
            size="sm"
            className="bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            onClick={onClose}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
