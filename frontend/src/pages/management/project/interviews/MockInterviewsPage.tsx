import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { MainLayout } from "@/components/layout/MainLayout";
import {
  MockInterviewLanguageProvider,
  MockInterviewLanguageSwitcher,
} from "./MockInterviewLanguage";
import { useMockInterviewLanguage } from "./mock-interview-language-context";
import { RecordedInterviewSendPanel } from "./RecordedInterviewSendPanel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { usePermissions } from "@/hooks/usePermissions";
import { normalizeRole, STUDENT_ROLE } from "@/utils/rbac.utils";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  MessageSquareText,
  Plus,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";

function dateTimeLabel(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export default function MockInterviewsPage() {
  return (
    <MockInterviewLanguageProvider>
      <MockInterviewsContent />
    </MockInterviewLanguageProvider>
  );
}

function MockInterviewsContent() {
  const { t } = useMockInterviewLanguage();
  const { hasPermission, activeRole } = usePermissions();
  const canManage = hasPermission("INTERVIEW_MANAGE");
  const canScore = hasPermission("INTERVIEW_SCORE");
  const studentView = normalizeRole(activeRole) === STUDENT_ROLE;
  const [tab, setTab] = useState<"invitations" | "send">("invitations");
  const recordedMineQuery = useQuery({
    queryKey: ["mock-interviews", "recorded-mine"],
    queryFn: mockInterviewApi.getMyRecordedInterviews,
    enabled: studentView,
    retry: false,
  });
  const recordedInvitationsQuery = useQuery({
    queryKey: ["mock-interviews", "recorded", false],
    queryFn: () => mockInterviewApi.getRecordedInterviewInvitations(false),
    enabled: !studentView && (canManage || canScore),
    retry: false,
    refetchInterval: (query) => query.state.data?.some((item) =>
      item.aiAnalysisStatus === "QUEUED"
      || item.aiAnalysisStatus === "PROCESSING"
      || item.aiAnalysisStatus === "RETRY_WAIT") ? 5000 : false,
  });

  const recordedInvitations = recordedMineQuery.data ?? [];
  const managedInvitations = recordedInvitationsQuery.data ?? [];
  const managedAwaitingCount = managedInvitations.filter((item) =>
    item.status === "INVITED" || item.status === "RECORDING",
  ).length;
  const managedSubmittedCount = managedInvitations.filter((item) => item.status === "SUBMITTED").length;
  const managedFeedbackCount = managedInvitations.filter((item) => item.feedbackPublished).length;
  const invitationNeedsResponseCount = recordedInvitations.filter((item) =>
    item.status === "INVITED" || item.status === "RECORDING",
  ).length;
  const recordedFeedbackCount = recordedInvitations.filter((item) => item.feedbackPublished).length;
  const metrics = studentView
    ? [
        {
          label: "Recorded interviews",
          value: recordedMineQuery.isPending || recordedMineQuery.isError ? "—" : recordedInvitations.length,
          caption: "Assignments in your account",
          icon: CalendarClock,
        },
        {
          label: "Awaiting your answer",
          value: recordedMineQuery.isPending || recordedMineQuery.isError ? "—" : invitationNeedsResponseCount,
          caption: "Invitations ready for recording",
          icon: Users,
        },
        {
          label: "Feedback ready",
          value: recordedMineQuery.isPending || recordedMineQuery.isError ? "—" : recordedFeedbackCount,
          caption: "Published interview feedback",
          icon: MessageSquareText,
        },
      ]
    : [
        {
            label: "Recorded invitations",
            value: recordedInvitationsQuery.isPending || recordedInvitationsQuery.isError ? "—" : managedInvitations.length,
            caption: "Video interviews sent to students",
            icon: CalendarClock,
        },
        {
            label: "Awaiting response",
            value: recordedInvitationsQuery.isPending || recordedInvitationsQuery.isError ? "—" : managedAwaitingCount,
            caption: "Invitations not yet submitted",
          icon: Users,
        },
        {
            label: "Submitted",
            value: recordedInvitationsQuery.isPending || recordedInvitationsQuery.isError ? "—" : managedSubmittedCount,
            caption: "Video answers ready to review",
          icon: CheckCircle2,
        },
        {
            label: "Feedback published",
            value: recordedInvitationsQuery.isPending || recordedInvitationsQuery.isError ? "—" : managedFeedbackCount,
            caption: "Scorecards shared with students",
            icon: MessageSquareText,
        },
      ];

  return (
    <MainLayout pathName={{ interviews: t("Mock Interviews") }}>
      <div className="mx-auto w-full max-w-7xl space-y-7 p-4 sm:p-6">
        <header className="relative isolate overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-800 via-slate-950 to-black px-6 py-7 text-white shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none sm:px-8 sm:py-9">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 z-0 size-80 rounded-full border border-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-16 z-0 size-56 rounded-full border border-white/10" />
          <div className="relative z-10 flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-4">
              <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-200">
                {t("Career readiness").toUpperCase()}
              </Badge>
              <div className="space-y-2">
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("Mock Interviews")}</h1>
                <p className="max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
                  {t("Give learners a structured place to practise, receive actionable feedback, and build confidence for real interviews.")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <MockInterviewLanguageSwitcher />
              {!studentView && (canManage || canScore) && (
                <Button asChild variant="outline" className="rounded-xl border-slate-600 bg-slate-900/60 text-slate-100 transition-all duration-200 hover:-translate-y-0.5 hover:bg-slate-800 hover:text-white hover:shadow-md motion-reduce:transition-none">
                  <Link to="/mock-interviews/recordings">Manage recorded invitations</Link>
                </Button>
              )}
              {!studentView && (canManage || canScore) && (
                <Button variant="secondary" className="rounded-xl font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none" onClick={() => setTab("send")}>
                  <Plus className="mr-2 size-4" />Create recorded invitation
                </Button>
              )}
            </div>
          </div>
        </header>

        <section aria-label={t("Interview overview")} className={`grid gap-3 ${studentView ? "sm:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4"}`}>
          {metrics.map(({ label, value, caption, icon: Icon }) => (
            <Card key={label} className="rounded-2xl border-slate-200 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none dark:border-slate-800">
              <CardContent className="flex items-start justify-between gap-4 p-5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-muted-foreground">{t(label)}</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t(caption)}</p>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                  <Icon className="size-5" />
                </span>
              </CardContent>
            </Card>
          ))}
        </section>

        <div role="tablist" aria-label={t("Interview workspace")} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          <Button role="tab" aria-selected={tab === "invitations"} variant={tab === "invitations" ? "default" : "ghost"} className="rounded-lg transition-colors" onClick={() => setTab("invitations")}>
          <CalendarClock className="mr-2 size-4" />{studentView ? t("My interviews") : t("Recorded interviews")}
          </Button>
          {!studentView && (canManage || canScore) && (
            <Button role="tab" aria-selected={tab === "send"} variant={tab === "send" ? "default" : "ghost"} className="rounded-lg transition-colors" onClick={() => setTab("send")}>
              <Plus className="mr-2 size-4" />Create invitation
            </Button>
          )}
        </div>

        {tab === "invitations" && (
          <section className="space-y-4 animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none">
            {!studentView && (canManage || canScore) && (
              <Card className="overflow-hidden rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
                <CardHeader className="border-b bg-slate-50/70 dark:bg-slate-900/40">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <CardTitle>{t("Recorded interview invitations")}</CardTitle>
                      <CardDescription className="mt-1">{t("Video-based interviews appear here. Open an invitation to track responses and review submitted answers.")}</CardDescription>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!recordedInvitationsQuery.isPending && !recordedInvitationsQuery.isError && (
                        <Badge variant="outline" className="rounded-full border-slate-300 bg-background px-3 py-1 tabular-nums dark:border-slate-700" aria-live="polite">
                          {managedInvitations.length} {t(managedInvitations.length === 1 ? "invitation" : "invitations")}
                        </Badge>
                      )}
                      <Button asChild size="sm" variant="outline" className="rounded-lg transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none">
                        <Link to="/mock-interviews/recordings">{t("Manage invitations")}</Link>
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 p-4 sm:p-5">
                  {recordedInvitationsQuery.isPending ? (
                    <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                      <span className="size-4 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900 dark:border-slate-700 dark:border-t-slate-100" />
                      {t("Loading recorded invitations…")}
                    </p>
                  ) : recordedInvitationsQuery.isError ? (
                    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed p-4 text-sm">
                      <p>{t("Recorded invitations could not be loaded. Please try again.")}</p>
                      <Button size="sm" variant="outline" onClick={() => void recordedInvitationsQuery.refetch()}>{t("Retry")}</Button>
                    </div>
                  ) : managedInvitations.length === 0 ? (
                    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center">
                      <span className="grid size-11 place-items-center rounded-xl border bg-slate-100 dark:border-slate-700 dark:bg-slate-900"><CalendarClock className="size-5" /></span>
                      <div>
                        <p className="font-medium">{t("No recorded invitations yet")}</p>
                        <p className="mt-1 max-w-md text-sm text-muted-foreground">{t("Create an invitation to choose questions, select students, and collect video answers.")}</p>
                      </div>
                      {(canManage || canScore) && <Button className="rounded-lg transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none" onClick={() => setTab("send")}><Plus className="mr-2 size-4" />{t("Create recorded invitation")}</Button>}
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2">
                        {managedInvitations.slice(0, 5).map((invitation, index) => (
                          <article key={invitation.id} className="flex flex-col gap-3 rounded-xl border p-3 transition-all duration-150 hover:border-slate-400 hover:shadow-sm motion-reduce:transition-none dark:hover:border-slate-600 sm:flex-row sm:items-center">
                            <span className="grid size-8 shrink-0 place-items-center rounded-full border bg-slate-50 text-xs font-semibold tabular-nums dark:bg-slate-900">{index + 1}</span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium">{invitation.recipientName}</p>
                              <p className="truncate text-xs text-muted-foreground">{invitation.interviewTypeName} · {invitation.recipientEmail}</p>
                              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                                <span>{t("Reviewer")}: {invitation.assignedReviewerName ?? t("Not assigned")}</span>
                                <span>{t("Invitation sent")}: {dateTimeLabel(invitation.createdAt)}</span>
                                {invitation.submittedAt ? (
                                  <span>{t("Completed")}: {dateTimeLabel(invitation.submittedAt)}</span>
                                ) : invitation.status === "INVITED" || invitation.status === "RECORDING" ? (
                                  <span>{t("Response due")}: {dateTimeLabel(invitation.videoExpiresAt)}</span>
                                ) : (
                                  <span>{t("Not submitted")}</span>
                                )}
                              </div>
                            </div>
                            <div className="flex flex-col items-start gap-1 sm:items-end">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge variant="outline" className="border-slate-300 dark:border-slate-700">{t(invitation.status)}</Badge>
                                <Badge variant="outline" className="border-slate-300 dark:border-slate-700">{t(invitation.aiAnalysisStatus)}</Badge>
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {invitation.feedbackPublished ? t("Feedback published") : invitation.scorecardSubmitted ? t("Ready to publish") : invitation.status === "SUBMITTED" ? t("Needs review") : t("Waiting for student")}
                              </span>
                            </div>
                          </article>
                        ))}
                      </div>
                      {managedInvitations.length > 5 && <p className="text-xs text-muted-foreground">{t("Showing the 5 most recent invitations out of {count}.", { count: managedInvitations.length })}</p>}
                    </>
                  )}
                </CardContent>
              </Card>
            )}
            {studentView && (
              <Card className="rounded-2xl">
                <CardHeader>
                  <CardTitle>
                    Recorded interviews assigned to you ({recordedMineQuery.isPending ? "…" : recordedMineQuery.isError ? "—" : recordedMineQuery.data?.length ?? 0})
                  </CardTitle>
                  <CardDescription>Open an assignment to review its questions and record your answers.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {recordedMineQuery.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading assignments…</p>
                    : recordedMineQuery.isError ? <div role="alert" className="space-y-2 text-sm"><p>Could not load recorded interview assignments.</p><Button size="sm" variant="outline" onClick={() => void recordedMineQuery.refetch()}>Retry</Button></div>
                      : recordedMineQuery.data?.length ? recordedMineQuery.data.map((item, index) => {
                        const statusLabel = item.feedbackPublished
                          ? "Feedback available"
                          : item.status === "SUBMITTED"
                            ? item.videoAvailable ? "Submitted · awaiting reviewer feedback" : "Video removed · submission remains on record"
                            : item.status === "CANCELLED"
                              ? "Cancelled by the interviewer"
                              : item.status === "EXPIRED"
                                ? "Expired"
                                : "Answer by recording a video";
                        const canOpen = item.feedbackPublished
                          || (item.status !== "CANCELLED" && item.status !== "EXPIRED");
                        return (
                          <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
                            <div className="flex items-start gap-3">
                              <span className="grid size-8 shrink-0 place-items-center rounded-full border text-sm font-semibold">{index + 1}</span>
                              <div>
                                <p className="font-medium">{item.interviewTypeName}</p>
                                <p className="text-sm text-muted-foreground">{statusLabel}</p>
                              </div>
                            </div>
                            {canOpen && <Button size="sm" variant="outline" asChild>
                              <Link to={`/student/mock-interviews/recorded/${item.id}`}>
                                {item.feedbackPublished ? "View feedback" : item.status === "SUBMITTED" ? "View submission" : "Open interview"}
                              </Link>
                            </Button>}
                          </div>
                        );
                      })
                        : <p className="text-sm text-muted-foreground">No recorded interviews have been assigned to you.</p>}
                </CardContent>
              </Card>
            )}
          </section>
        )}

        {tab === "send" && !studentView && (canManage || canScore) && <RecordedInterviewSendPanel />}
      </div>
    </MainLayout>
  );
}
