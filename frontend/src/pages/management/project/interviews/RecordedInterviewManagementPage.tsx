import {
  mockInterviewApi,
  type RecordedInterviewAnalysis,
  type RecordedInterviewInvitation,
} from "@/api/features/mock-interviews.api";
import { MainLayout } from "@/components/layout/MainLayout";
import { usePermissions } from "@/hooks/usePermissions";
import ConfirmDialog from "@/components/ui/confirmdialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { RecordedInterviewScorecard, RecordedInterviewScorecardRequest } from "@/types/features/mock-interviews";
import { ADMIN_ROLE, normalizeRole } from "@/utils/rbac.utils";
import { describeApiError } from "@/utils/api-error.utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Ban,
  BrainCircuit,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock3,
  ExternalLink,
  LoaderCircle,
  MessageSquareText,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Trash2,
  Users,
  Video,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";

const EMPTY_INVITATIONS: RecordedInterviewInvitation[] = [];

function dateLabel(value: string | null) {
  return value ? new Date(value).toLocaleString() : "—";
}

function scorecardDraft(value: RecordedInterviewScorecard): RecordedInterviewScorecardRequest {
  return {
    version: value.version,
    privateNotes: value.privateNotes ?? "",
    overallFeedback: value.overallFeedback ?? "",
    recommendation: value.recommendation ?? "",
    submit: false,
    questionScores: (value.questionScores ?? []).map((score) => ({
      questionNumber: score.questionNumber,
      score: score.score,
      feedback: score.feedback ?? "",
    })),
    scores: value.scores.map((score) => ({
      competencyName: score.competencyName,
      score: score.score,
      feedback: score.feedback ?? "",
    })),
  };
}

export default function RecordedInterviewManagementPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { invitationId: invitationIdParam } = useParams();
  const { hasPermission, activeRole } = usePermissions();
  const canPublish = hasPermission("INTERVIEW_PUBLISH") || hasPermission("INTERVIEW_MANAGE");
  const canManage = hasPermission("INTERVIEW_MANAGE");
  const canDeleteVideo = normalizeRole(activeRole) === ADMIN_ROLE && hasPermission("INTERVIEW_MANAGE");
  const [showViolationLog, setShowViolationLog] = useState(false);
  const [selectedForPublish, setSelectedForPublish] = useState<Set<number>>(() => new Set());
  const parsedInvitationId = invitationIdParam == null ? null : Number(invitationIdParam);
  const selectedId = parsedInvitationId != null && Number.isSafeInteger(parsedInvitationId) && parsedInvitationId > 0
    ? parsedInvitationId
    : null;
  const [archivedView, setArchivedView] = useState(false);
  const [listSearch, setListSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "INVITED" | "RECORDING" | "SUBMITTED" | "CANCELLED" | "EXPIRED"
  >("ALL");
  const [deleteTarget, setDeleteTarget] = useState<RecordedInterviewInvitation | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RecordedInterviewInvitation | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<RecordedInterviewInvitation | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<RecordedInterviewInvitation | null>(null);
  const invitationsQuery = useQuery({
    queryKey: ["mock-interviews", "recorded", archivedView],
    queryFn: () => mockInterviewApi.getRecordedInterviewInvitations(archivedView),
    refetchInterval: (query) => query.state.data?.some((row) =>
      row.aiAnalysisStatus === "QUEUED"
      || row.aiAnalysisStatus === "PROCESSING"
      || row.aiAnalysisStatus === "RETRY_WAIT") ? 5000 : false,
  });
  const rows = invitationsQuery.data ?? EMPTY_INVITATIONS;
  const visibleRows = useMemo(() => {
    const query = listSearch.trim().toLocaleLowerCase();
    return rows.filter((row) => {
      const matchesSearch = !query
        || `${row.recipientName} ${row.recipientEmail} ${row.interviewTypeName} ${row.assignedReviewerName ?? ""}`.toLocaleLowerCase().includes(query);
      return matchesSearch && (statusFilter === "ALL" || row.status === statusFilter);
    });
  }, [listSearch, rows, statusFilter]);
  const publishableVisibleRows = visibleRows.filter((row) =>
    row.scorecardSubmitted && !row.feedbackPublished && row.reviewAllowed);
  const selectedInvitation = rows.find((row) => row.id === selectedId);
  const analysisQuery = useQuery({
    queryKey: ["mock-interviews", "recorded-analysis", selectedId],
    queryFn: () => mockInterviewApi.getRecordedInterviewAnalysis(selectedId!),
    enabled: selectedId != null && selectedInvitation?.transcriptAvailable === true,
    retry: false,
  });
  const cancelMutation = useMutation({
    mutationFn: (id: number) => mockInterviewApi.cancelRecordedInterviewInvitation(id),
    onSuccess: async (_, id) => {
      await queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] });
      setCancelTarget(null);
      if (selectedId === id) {
        navigate("/mock-interviews/recordings");
      }
      toast.success("Invitation cancelled", {
        description: "The student can no longer open this invitation. You can archive it from the list.",
      });
    },
    onError: (error: unknown) => toast.error("Could not cancel invitation", {
      description: describeApiError(error).message,
    }),
  });
  const archiveMutation = useMutation({
    mutationFn: (id: number) => mockInterviewApi.archiveRecordedInterviewInvitation(id),
    onSuccess: async (_, id) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] }),
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded-mine"] }),
      ]);
      setArchiveTarget(null);
      if (selectedId === id) {
        navigate("/mock-interviews/recordings");
      }
      toast.success("Invitation archived", {
        description: "It is hidden from the active list. You can find it in Archived invitations.",
      });
    },
    onError: (error: unknown) => toast.error("Could not archive invitation", {
      description: describeApiError(error).message,
    }),
  });
  const restoreMutation = useMutation({
    mutationFn: (id: number) => mockInterviewApi.restoreRecordedInterviewInvitation(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] });
      setRestoreTarget(null);
      toast.success("Invitation restored", {
        description: "It is visible in the active list again. A cancelled or expired invite remains unavailable to the student.",
      });
    },
    onError: (error: unknown) => toast.error("Could not restore invitation", {
      description: describeApiError(error).message,
    }),
  });
  const bulkPublishMutation = useMutation({
    mutationFn: (ids: number[]) => mockInterviewApi.publishRecordedInterviewFeedbackBatch(ids),
    onSuccess: async (published) => {
      setSelectedForPublish(new Set());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] }),
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded-mine"] }),
      ]);
      toast.success(`${published.length} interview result(s) published.`);
    },
    onError: (error: unknown) => toast.error("Could not publish the selected results", {
      description: describeApiError(error).message,
    }),
  });
  const analyzeMutation = useMutation({
    mutationFn: (id: number) => mockInterviewApi.analyzeRecordedInterview(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] });
      toast.success("AI scoring analysis started", {
        description: "The single AI scoring button will become available to apply suggestions when processing finishes.",
      });
    },
    onError: (error: unknown) => toast.error("Could not start AI scoring analysis", {
      description: describeApiError(error).message,
    }),
  });

  const deleteVideoMutation = useMutation({
    mutationFn: (id: number) => mockInterviewApi.deleteRecordedInterviewVideo(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] });
      setDeleteTarget(null);
      toast.success("Video deleted. The invitation and scorecard are preserved.");
    },
    onError: () => toast.error("Could not delete the video. Refresh the list and try again."),
  });

  function openReview(id: number) {
    navigate(`/mock-interviews/recordings/${id}`);
  }

  function invitationActions(row: RecordedInterviewInvitation) {
    return (
      <div className="flex flex-wrap gap-2 whitespace-nowrap" role="group" aria-label={`Actions for ${row.recipientName}`}>
        {!archivedView && row.status === "SUBMITTED" && row.reviewAllowed && (
          <Button
            size="sm"
            variant={selectedId === row.id ? "default" : "outline"}
            className="transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none"
            onClick={() => void openReview(row.id)}
          >
            <Video className="mr-2 size-4" />{row.scorecardSubmitted ? "Review feedback" : "Review & score"}
          </Button>
        )}
        {!archivedView && canDeleteVideo && row.videoAvailable && (
          <Button size="sm" variant="outline" className="transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none" onClick={() => setDeleteTarget(row)}>
            <Trash2 className="mr-1.5 size-4" />Delete video
          </Button>
        )}
        {!archivedView && (row.status === "INVITED" || row.status === "RECORDING") && (
          <Button size="sm" variant="outline" className="transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none" onClick={() => setCancelTarget(row)}>
            <Ban className="mr-1.5 size-4" />Cancel invitation
          </Button>
        )}
        {!archivedView && (row.status === "CANCELLED" || row.status === "EXPIRED") && row.submittedAt == null && (
          <Button size="sm" variant="outline" className="transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none" onClick={() => setArchiveTarget(row)}>
            <Archive className="mr-1.5 size-4" />Archive
          </Button>
        )}
        {archivedView && row.archived && (
          <Button size="sm" variant="outline" className="transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none" onClick={() => setRestoreTarget(row)}>
            <RotateCcw className="mr-1.5 size-4" />Restore
          </Button>
        )}
      </div>
    );
  }

  return (
    <MainLayout pathName={{ interviews: "Mock Interviews", recordings: "Recorded interviews" }}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
        {invitationIdParam == null && <>
        <Button variant="ghost" className="-ml-3 transition-transform duration-200 hover:-translate-x-0.5 motion-reduce:transition-none" asChild><Link to="/mock-interviews"><ArrowLeft className="mr-2 size-4" />Back to Mock Interviews</Link></Button>
        <header className="relative isolate overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-800 via-slate-950 to-black px-5 py-6 text-white shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none sm:px-8 sm:py-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-20 size-64 rounded-full border border-white/10" />
          <div className="relative flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl space-y-3">
              <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-200">RECORDED WORKFLOW</Badge>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Recorded interviews</h1>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  Manage invitations, review transcripts and AI suggestions, then publish feedback. Submitted videos are retained for up to 30 days.
                </p>
              </div>
            </div>
            <Button asChild variant="secondary" className="relative w-full rounded-xl font-semibold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none md:w-auto">
              <Link to="/mock-interviews"><Plus className="mr-2 size-4" />Create invitation</Link>
            </Button>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Invitation workspace</h2>
            <p className="text-sm text-muted-foreground">Search, filter, and review each student's progress.</p>
          </div>
          <div className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900" role="tablist" aria-label="Invitation list">
            <Button type="button" role="tab" aria-selected={!archivedView} variant={!archivedView ? "default" : "ghost"} className="rounded-lg transition-colors" onClick={() => setArchivedView(false)}>
              <Users className="mr-2 size-4" />Active invitations
            </Button>
            <Button type="button" role="tab" aria-selected={archivedView} variant={archivedView ? "default" : "ghost"} className="rounded-lg transition-colors" onClick={() => setArchivedView(true)}>
              <Archive className="mr-2 size-4" />Archived
            </Button>
          </div>
        </div>

        {!invitationsQuery.isPending && !invitationsQuery.isError && (
          <section aria-label="Interview counts" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total invitations", count: rows.length, icon: Users },
              { label: "Awaiting response", count: rows.filter((row) => row.status === "INVITED" || row.status === "RECORDING").length, icon: Clock3 },
              { label: "Submitted", count: rows.filter((row) => row.status === "SUBMITTED").length, icon: CheckCircle2 },
              { label: "Feedback published", count: rows.filter((row) => row.feedbackPublished).length, icon: MessageSquareText },
            ].map(({ label, count, icon: Icon }) => (
              <Card key={label} className="rounded-2xl border-slate-200 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none dark:border-slate-800">
                <CardContent className="flex items-start justify-between gap-3 p-4 sm:p-5">
                  <div>
                    <p className="text-sm text-muted-foreground">{label}</p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums">{count}</p>
                  </div>
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                    <Icon className="size-5" />
                  </span>
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        <Card className="overflow-hidden rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
          <CardHeader className="border-b bg-slate-50/70 dark:bg-slate-900/40">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-lg">{archivedView ? "Archived invitations" : "Invitations and submissions"}</CardTitle>
                <CardDescription className="mt-1">{archivedView ? "Archived records are hidden from students and can be restored to the active list." : "Cancel an invitation before archiving it. Submitted interviews remain in the active record and cannot be archived."}</CardDescription>
              </div>
              <Badge variant="outline" className="rounded-full border-slate-300 bg-background px-3 py-1 tabular-nums dark:border-slate-700" aria-live="polite">
                {visibleRows.length}{visibleRows.length !== rows.length ? ` of ${rows.length}` : ""} {rows.length === 1 ? "invitation" : "invitations"}
              </Badge>
              {canPublish && !archivedView && <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" disabled={!publishableVisibleRows.length} onClick={() => setSelectedForPublish(new Set(publishableVisibleRows.map((row) => row.id)))}>
                  Select ready ({publishableVisibleRows.length})
                </Button>
                <Button type="button" size="sm" disabled={!selectedForPublish.size || bulkPublishMutation.isPending} onClick={() => bulkPublishMutation.mutate([...selectedForPublish])}>
                  <Send className="mr-2 size-4" />{bulkPublishMutation.isPending ? "Publishing…" : `Publish selected (${selectedForPublish.size})`}
                </Button>
              </div>}
            </div>
          </CardHeader>
          <CardContent className="space-y-4 p-4 sm:p-6">
            {invitationsQuery.isPending ? <div role="status" className="flex items-center justify-center gap-3 py-12 text-sm text-muted-foreground"><LoaderCircle className="size-5 animate-spin" /><span>Loading invitations…</span></div> : invitationsQuery.isError ? <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center"><p className="font-medium">Could not load recorded interviews.</p><p className="text-sm text-muted-foreground">Check your connection and try again.</p><Button variant="outline" onClick={() => void invitationsQuery.refetch()}>Retry</Button></div> : rows.length === 0 ? <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-5 py-12 text-center animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none">
              <span className="grid size-12 place-items-center rounded-2xl border bg-slate-100 dark:border-slate-700 dark:bg-slate-900"><CalendarClock className="size-5" /></span>
              <div><p className="font-semibold">{archivedView ? "No archived invitations" : "No recorded invitations yet"}</p><p className="mt-1 max-w-md text-sm text-muted-foreground">{archivedView ? "Cancelled or expired invitations you archive will appear here." : "Create an invitation to select questions, choose students, and start collecting video answers."}</p></div>
              {!archivedView && <Button asChild className="mt-1 rounded-xl transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none"><Link to="/mock-interviews"><Plus className="mr-2 size-4" />Create first invitation</Link></Button>}
            </div> : (
              <>
                <div className="grid gap-3 rounded-xl border bg-slate-50/60 p-3 dark:bg-slate-900/30 sm:grid-cols-[minmax(0,1fr)_220px] sm:p-4">
                  <label className="relative grid gap-1.5 text-sm font-medium">
                    <span>Search invitations</span>
                    <Search className="absolute left-3 top-9 size-4 text-muted-foreground" aria-hidden="true" />
                    <Input
                      className="pl-9"
                      value={listSearch}
                      onChange={(event) => setListSearch(event.target.value)}
                      placeholder="Student name, email, or interview title"
                    />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>Status</span>
                    <select
                      className="h-10 rounded-md border bg-background px-3 text-sm font-normal outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring"
                      value={statusFilter}
                      onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
                    >
                      <option value="ALL">All statuses</option>
                      <option value="INVITED">Invited</option>
                      <option value="RECORDING">Recording</option>
                      <option value="SUBMITTED">Submitted</option>
                      <option value="CANCELLED">Cancelled</option>
                      <option value="EXPIRED">Expired</option>
                    </select>
                  </label>
                </div>
                {visibleRows.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-6 text-center">
                    <p className="text-sm text-muted-foreground">No invitations match these filters.</p>
                    <Button
                      className="mt-3"
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => { setListSearch(""); setStatusFilter("ALL"); }}
                    >
                      Clear filters
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3 xl:hidden">
                      {visibleRows.map((row, index) => (
                        <article key={row.id} className={`rounded-2xl border p-4 transition-all duration-200 hover:shadow-sm motion-reduce:transition-none ${selectedId === row.id ? "border-slate-900 bg-slate-50/70 dark:border-slate-200 dark:bg-slate-900/60" : "bg-background"}`}>
                          <div className="flex items-start justify-between gap-3">
                            {canPublish && row.scorecardSubmitted && !row.feedbackPublished && row.reviewAllowed && <input aria-label={`Select ${row.recipientName} for publication`} type="checkbox" checked={selectedForPublish.has(row.id)} onChange={(event) => setSelectedForPublish((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(row.id);
                              else next.delete(row.id);
                              return next;
                            })} />}
                            <div className="flex min-w-0 items-start gap-3">
                              <span className="grid size-8 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular-nums">{index + 1}</span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold">{row.recipientName}</p>
                                <p className="break-all text-xs text-muted-foreground">{row.recipientEmail}</p>
                                <p className="mt-2 font-medium">{row.interviewTypeName}</p>
                                <p className="mt-1 text-xs text-muted-foreground">Reviewer: {row.assignedReviewerName ?? "Invitation creator"}</p>
                              </div>
                            </div>
                            <Badge variant="outline" className="max-w-36 shrink-0 whitespace-normal text-center text-[10px] leading-4">
                              {row.status === "SUBMITTED" && !row.videoAvailable ? "SUBMITTED · VIDEO DELETED" : row.status.replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900/60">
                            <div><dt className="text-muted-foreground">Feedback</dt><dd className="mt-1 font-medium">{row.feedbackPublished ? "Published" : row.scorecardSubmitted ? "Ready to publish" : row.status === "SUBMITTED" ? "Needs review" : "—"}</dd></div>
                            <div><dt className="text-muted-foreground">Submitted</dt><dd className="mt-1 font-medium">{dateLabel(row.submittedAt)}</dd></div>
                            <div><dt className="text-muted-foreground">Video expires</dt><dd className="mt-1 font-medium">{dateLabel(row.videoExpiresAt)}</dd></div>
                          </dl>
                          <div className="mt-4 border-t pt-3">{invitationActions(row)}</div>
                        </article>
                      ))}
                    </div>
                    <div className="hidden overflow-x-auto rounded-xl border xl:block">
                      <table className="w-full min-w-[1180px] text-left text-sm">
                        <thead className="sticky top-0 bg-slate-100 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                          <tr><th className="p-3 font-medium">Publish</th>{["#", "Recipient", "Interview", "Reviewer", "Status", "Submitted", "Video expires", "Feedback", "Actions"].map((label) => <th key={label} className="p-3 font-medium">{label}</th>)}</tr>
                        </thead>
                        <tbody>
                          {visibleRows.map((row, index) => (
                            <tr key={row.id} className={`border-t transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/50 ${selectedId === row.id ? "bg-slate-50 dark:bg-slate-900/70" : ""}`}>
                              <td className="p-3">{canPublish && row.scorecardSubmitted && !row.feedbackPublished && row.reviewAllowed && <input aria-label={`Select ${row.recipientName} for publication`} type="checkbox" checked={selectedForPublish.has(row.id)} onChange={(event) => setSelectedForPublish((current) => {
                                const next = new Set(current);
                                if (event.target.checked) next.add(row.id);
                                else next.delete(row.id);
                                return next;
                              })} />}</td>
                              <td className="p-3 tabular-nums">{index + 1}</td>
                              <td className="p-3"><p className="font-medium">{row.recipientName}</p><p className="text-xs text-muted-foreground">{row.recipientEmail}</p></td>
                              <td className="p-3">{row.interviewTypeName}</td>
                              <td className="p-3">{row.assignedReviewerName ?? "Invitation creator"}</td>
                              <td className="p-3"><Badge variant="outline" className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200">{row.status === "SUBMITTED" && !row.videoAvailable ? "SUBMITTED · VIDEO DELETED" : row.status.replace(/_/g, " ")}</Badge></td>
                              <td className="p-3">{dateLabel(row.submittedAt)}</td>
                              <td className="p-3">{dateLabel(row.videoExpiresAt)}</td>
                              <td className="p-3">{row.feedbackPublished ? "Published" : row.scorecardSubmitted ? "Ready to publish" : row.status === "SUBMITTED" ? "Needs review" : "—"}</td>
                              <td className="p-3">{invitationActions(row)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </>
            )}
          </CardContent>
        </Card>
        </>}

        {invitationIdParam != null && (
          <>
            <Button variant="ghost" className="-ml-3" asChild><Link to="/mock-interviews/recordings"><ArrowLeft className="mr-2 size-4" />Back to recorded interviews</Link></Button>
            {selectedId == null ? (
              <Card><CardContent className="p-6" role="alert">Invalid recorded interview ID.</CardContent></Card>
            ) : invitationsQuery.isPending ? (
              <Card><CardContent className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" />Loading recorded interview…</CardContent></Card>
            ) : invitationsQuery.isError ? (
              <Card><CardContent className="space-y-3 p-6" role="alert"><p>Could not load this recorded interview.</p><Button variant="outline" onClick={() => void invitationsQuery.refetch()}>Retry</Button></CardContent></Card>
            ) : !selectedInvitation ? (
              <Card><CardContent className="p-6" role="alert">Recorded interview not found or you do not have permission to review it.</CardContent></Card>
            ) : <div key={selectedId} className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none">
          <header className="relative isolate overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-800 via-slate-950 to-black px-5 py-6 text-white shadow-sm animate-in fade-in slide-in-from-bottom-2 duration-200 motion-reduce:animate-none sm:px-7">
            <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-20 size-64 rounded-full border border-white/10" />
            <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
              <div>
                <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-200">RECORDED INTERVIEW REVIEW</Badge>
                <h1 className="mt-3 text-2xl font-semibold tracking-tight">{selectedInvitation.recipientName}</h1>
                <p className="mt-1 text-sm text-slate-300">{selectedInvitation.interviewTypeName}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-100">{selectedInvitation.status.replace(/_/g, " ")}</Badge>
                <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-100">AI {selectedInvitation.aiAnalysisStatus.replace(/_/g, " ")}</Badge>
                {selectedInvitation.failureReason && <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-100">Auto-stopped</Badge>}
              </div>
            </div>
            <dl className="relative mt-5 grid gap-3 border-t border-white/10 pt-4 text-sm sm:grid-cols-4">
              <div><dt className="text-slate-400">Submitted</dt><dd className="mt-1 font-medium">{dateLabel(selectedInvitation.submittedAt)}</dd></div>
              <div><dt className="text-slate-400">Reviewer completed</dt><dd className="mt-1 font-medium">{dateLabel(selectedInvitation.scorecardSubmittedAt)}</dd></div>
              <div><dt className="text-slate-400">Reviewer</dt><dd className="mt-1 font-medium">{selectedInvitation.assignedReviewerName ?? "Invitation creator"}</dd></div>
              <div><dt className="text-slate-400">Video expires</dt><dd className="mt-1 font-medium">{dateLabel(selectedInvitation.videoExpiresAt)}</dd></div>
            </dl>
            {selectedInvitation.failureReason && <p className="relative mt-3 rounded-lg border border-white/20 bg-white/5 p-3 text-sm">{selectedInvitation.failureReason}</p>}
            {selectedInvitation.violationEvents.length > 0 && <Button type="button" size="sm" variant="outline" className="relative mt-3 border-slate-600 bg-slate-900/60 text-slate-100 hover:bg-slate-800" onClick={() => setShowViolationLog(true)}>
              <AlertCircle className="mr-2 size-4" />View violation log ({selectedInvitation.violationEvents.length})
            </Button>}
          </header>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.4fr)]">
            <RecordedInterviewVideoReview key={`${selectedId}-${selectedInvitation.videoAvailable}`} invitation={selectedInvitation} />
            <RecordedInterviewScorecardEditor
              key={selectedId}
              invitation={selectedInvitation}
              canPublish={canPublish}
              canManage={canManage}
              analysis={analysisQuery.data}
              isAnalyzing={analyzeMutation.isPending}
              onAnalyze={() => analyzeMutation.mutate(selectedId)}
              onPublished={() => void invitationsQuery.refetch()}
            />
          </div>
            </div>}
          </>
        )}
      </main>
      <Dialog open={showViolationLog} onOpenChange={setShowViolationLog}>
        <DialogContent>
          <DialogHeader><DialogTitle>Student interview event log</DialogTitle><DialogDescription>Events are stored with timestamps and kept alongside the submitted evidence.</DialogDescription></DialogHeader>
          <ol className="max-h-80 space-y-2 overflow-auto">
            {(selectedInvitation?.violationEvents ?? []).map((event, index) => <li key={`${event.occurredAt}-${index}`} className="flex flex-wrap justify-between gap-2 rounded-lg border p-3 text-sm"><span>{event.description}</span><time className="text-xs text-muted-foreground">{dateLabel(event.occurredAt)}</time></li>)}
            {(selectedInvitation?.violationEvents ?? []).length === 0 && <li className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No rule violations recorded.</li>}
          </ol>
          <DialogFooter><Button onClick={() => setShowViolationLog(false)}>Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={deleteTarget != null}
        title="Delete this recording video?"
        description={deleteTarget
          ? `Permanently delete the video submitted by ${deleteTarget.recipientName}? The invitation and any scorecard or published feedback will be preserved.`
          : undefined}
        confirmLabel="Delete video"
        loadingLabel="Deleting video…"
        destructive={false}
        loading={deleteVideoMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => { if (deleteTarget) deleteVideoMutation.mutate(deleteTarget.id); }}
      />
      <ConfirmDialog
        open={cancelTarget != null}
        title="Cancel this interview invitation?"
        description={cancelTarget
          ? `The invitation for ${cancelTarget.recipientName} will be cancelled and any partial recording will be removed. The student will no longer be able to open it.`
          : undefined}
        confirmLabel="Cancel invitation"
        loadingLabel="Cancelling…"
        destructive={false}
        loading={cancelMutation.isPending}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => { if (cancelTarget) cancelMutation.mutate(cancelTarget.id); }}
      />
      <ConfirmDialog
        open={archiveTarget != null}
        title="Archive this invitation?"
        description={archiveTarget
          ? `Hide the cancelled or expired invitation for ${archiveTarget.recipientName} from the active list? This does not permanently delete its audit record. Submitted interviews cannot be archived.`
          : undefined}
        confirmLabel="Archive invitation"
        loadingLabel="Archiving…"
        destructive={false}
        loading={archiveMutation.isPending}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => { if (archiveTarget) archiveMutation.mutate(archiveTarget.id); }}
      />
      <ConfirmDialog
        open={restoreTarget != null}
        title="Restore this invitation?"
        description={restoreTarget
          ? `Show the invitation for ${restoreTarget.recipientName} in the active list again? A cancelled or expired invitation will remain unavailable to the student.`
          : undefined}
        confirmLabel="Restore invitation"
        loadingLabel="Restoring…"
        destructive={false}
        loading={restoreMutation.isPending}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={() => { if (restoreTarget) restoreMutation.mutate(restoreTarget.id); }}
      />
    </MainLayout>
  );
}

function RecordedInterviewVideoReview({ invitation }: { invitation: RecordedInterviewInvitation }) {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [showVideo, setShowVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);

  useEffect(() => {
    if (!showVideo || !invitation.videoAvailable || videoUrl) return;
    let active = true;
    void mockInterviewApi.getRecordedInterviewVideo(invitation.id)
      .then((blob) => {
        if (active) setVideoUrl(URL.createObjectURL(blob));
      })
      .catch((cause: unknown) => {
        if (!active) return;
        const apiError = describeApiError(cause, "Không thể tải video. Hãy thử lại.");
        const detail = apiError.status === 404
          ? "Video không có trên máy chủ hoặc đã hết hạn."
          : apiError.kind === "upstream"
            ? "Máy chủ chưa thể trả video. Hãy thử lại."
            : apiError.kind === "network"
              ? "Không thể nhận video. Kết nối có thể bị gián đoạn hoặc trình duyệt không đủ tài nguyên; hãy kiểm tra rồi thử lại."
              : apiError.message;
        const message = apiError.status ? `Không thể tải video (HTTP ${apiError.status}). ${detail}` : detail;
        setShowVideo(false);
        setVideoError(message);
        toast.error("Không thể tải video", { description: message });
      });
    return () => { active = false; };
  }, [invitation.id, invitation.videoAvailable, showVideo, videoUrl]);

  return <Card className="overflow-hidden rounded-2xl shadow-sm xl:sticky xl:top-4">
    <CardHeader className="border-b bg-slate-50/80 dark:bg-slate-900/50"><CardTitle className="flex items-center gap-2"><Video className="size-5" />Video review</CardTitle><CardDescription>Recording #{invitation.id}. The student can see feedback only after you publish it.</CardDescription></CardHeader>
    <CardContent className="space-y-3">
      {videoUrl && showVideo ? (
        <div className="space-y-3 animate-in fade-in duration-300 motion-reduce:animate-none">
          <Button type="button" size="sm" variant="outline" onClick={() => setShowVideo(false)}>
            <ChevronDown className="mr-2 size-4 rotate-180" />Hide student video
          </Button>
          <video className="max-h-[70vh] w-full rounded-xl bg-black" controls src={videoUrl} onError={() => setPlaybackError("Trình duyệt không thể phát video này. Hãy mở trang bằng Chrome hoặc Edge.")} />
          {playbackError && <p role="alert" className="text-sm">{playbackError}</p>}
          <a className="inline-flex items-center text-sm underline underline-offset-4" href={videoUrl} target="_blank" rel="noreferrer">Open video in new tab <ExternalLink className="ml-1 size-3" /></a>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          <p>{invitation.status === "SUBMITTED" && !invitation.videoAvailable ? "An Admin deleted this video. The submission and scorecard remain on record." : "Show the student's video only when you are ready to review it."}</p>
          {videoError && <p role="alert">{videoError}</p>}
          {showVideo && <p role="status">Đang tải video…</p>}
          <Button type="button" variant="outline" disabled={!invitation.videoAvailable} onClick={() => {
            if (showVideo) {
              setShowVideo(false);
              return;
            }
            setVideoError(null);
            setPlaybackError(null);
            setShowVideo(true);
          }}>
            <Video className="mr-2 size-4" />{showVideo ? "Hủy tải video" : videoError ? "Thử tải lại video" : "Show student video"}
          </Button>
        </div>
      )}
    </CardContent>
  </Card>;
}

function RecordedInterviewTranscriptPanel({
  invitation,
  analysis,
}: {
  invitation: RecordedInterviewInvitation;
  analysis?: RecordedInterviewAnalysis;
}) {
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle>Student answers</CardTitle>
        <CardDescription>Question text, saved speech transcript, and reviewer score are shown together for every question.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {invitation.questions.length > 0 ? invitation.questions.map((question, index) => (
          <article key={index} className="space-y-3 rounded-xl border p-4">
            <RecordedInterviewAnswerEvidence invitation={invitation} analysis={analysis} question={question} questionNumber={index + 1} />
          </article>
        )) : <p className="rounded-lg border p-3 text-sm text-muted-foreground">No questions were saved for this interview.</p>}
      </CardContent>
    </Card>
  );
}

function RecordedInterviewAnswerEvidence({
  invitation, analysis, question, questionNumber,
}: {
  invitation: RecordedInterviewInvitation;
  analysis?: RecordedInterviewAnalysis;
  question: string;
  questionNumber: number;
}) {
  const transcript = analysis?.transcripts.find((item) => item.questionNumber === questionNumber);
  const savedAnswer = invitation.answers.find((item) => item.questionNumber === questionNumber);
  const answerText = transcript?.answer || savedAnswer?.answer || "";
  return <>
    <div className="space-y-1">
      <p className="font-medium">Question {questionNumber}{savedAnswer?.submitted ? " · Submitted" : ""}</p>
      <p className="whitespace-pre-wrap text-sm leading-6">{question}</p>
    </div>
    <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
      <p className="text-xs font-medium text-muted-foreground">Student answer transcript</p>
      <p className="mt-2 whitespace-pre-wrap text-sm leading-6">{answerText || "No answer was submitted for this question."}</p>
      {transcript && !transcript.speechDetected && <p className="mt-2 text-xs text-muted-foreground">{transcript.reviewNote || "No speech was confidently detected for this answer."}</p>}
      {savedAnswer?.updatedAt && <p className="mt-2 text-xs text-muted-foreground">Last saved {dateLabel(savedAnswer.updatedAt)}</p>}
    </div>
  </>;
}

function RecordedInterviewScorecardEditor({
  invitation,
  canPublish,
  canManage,
  analysis,
  isAnalyzing,
  onAnalyze,
  onPublished,
}: {
  invitation: RecordedInterviewInvitation;
  canPublish: boolean;
  canManage: boolean;
  analysis?: RecordedInterviewAnalysis;
  isAnalyzing: boolean;
  onAnalyze: () => void;
  onPublished: () => void;
}) {
  const invitationId = invitation.id;
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["mock-interviews", "recorded-scorecard", invitationId],
    queryFn: () => mockInterviewApi.getRecordedInterviewScorecard(invitationId),
  });
  const [draftOverride, setDraftOverride] = useState<RecordedInterviewScorecardRequest | null>(null);
  const [confirmAction, setConfirmAction] = useState<"submit" | "publish" | "reopen" | null>(null);
  const [openQuestion, setOpenQuestion] = useState<number | null>(1);
  const draft = draftOverride ?? (query.data ? scorecardDraft(query.data) : null);

  const saveMutation = useMutation({
    mutationFn: (submit: boolean) => mockInterviewApi.saveRecordedInterviewScorecard(invitationId, { ...draft!, submit }),
    onSuccess: async (value) => {
      setDraftOverride(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded-scorecard", invitationId] }),
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] }),
      ]);
      toast.success(value.submittedAt ? "Scorecard submitted. Publish it when you are ready to share it." : "Scorecard draft saved.");
    },
    onError: () => toast.error("Could not save the scorecard. Reload it and try again."),
  });
  const publishMutation = useMutation({
    mutationFn: () => mockInterviewApi.publishRecordedInterviewFeedback(invitationId),
    onSuccess: async () => {
      setDraftOverride(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded-scorecard", invitationId] }),
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] }),
      ]);
      onPublished();
      toast.success("Feedback published for the student.");
    },
    onError: () => toast.error("Could not publish feedback. Submit the complete scorecard first."),
  });
  const reopenMutation = useMutation({
    mutationFn: () => mockInterviewApi.reopenRecordedInterviewScorecard(invitationId),
    onSuccess: async () => {
      setDraftOverride(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded-scorecard", invitationId] }),
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] }),
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded-mine"] }),
      ]);
      toast.success("Scorecard reopened. The revision is recorded in the audit history.");
    },
    onError: (error: unknown) => toast.error("Could not reopen the scorecard", {
      description: describeApiError(error).message,
    }),
  });

  if (query.isPending) return <Card><CardContent className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" />Loading scorecard…</CardContent></Card>;
  if (query.isError || !query.data || !draft) return <div className="space-y-5"><Card><CardContent className="space-y-3 p-6" role="alert"><p>Could not load the scoring rubric for this recording.</p><Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></CardContent></Card><RecordedInterviewTranscriptPanel invitation={invitation} analysis={analysis} /></div>;

  const locked = Boolean(query.data.submittedAt || query.data.publishedAt);
  const busy = saveMutation.isPending || publishMutation.isPending || reopenMutation.isPending;
  const hasAiSuggestions = Boolean(analysis && (
    analysis.proposals.length > 0
    || analysis.overallFeedbackSuggestion
    || analysis.recommendationSuggestion
  ));
  const aiProcessing = isAnalyzing
    || invitation.aiAnalysisStatus === "QUEUED"
    || invitation.aiAnalysisStatus === "PROCESSING"
    || invitation.aiAnalysisStatus === "RETRY_WAIT";
  const canGenerateAi = invitation.videoAvailable
    && invitation.aiAnalysisStatus !== "NOT_CONSENTED"
    && (!analysis || invitation.aiAnalysisStatus === "FAILED");
  const scoredCriteria = draft.scores.flatMap((score, index) => {
    const criterion = query.data.scores[index];
    return score.score != null && criterion != null && criterion.maxScore > 0
      ? [{ score: score.score, maxScore: criterion.maxScore, weight: criterion.weight }]
      : [];
  });
  const scoredWeight = scoredCriteria.reduce((total, criterion) => total + criterion.weight, 0);
  const weightedPercent = scoredWeight > 0
    ? scoredCriteria.reduce((total, criterion) => total + criterion.score / criterion.maxScore * criterion.weight, 0) / scoredWeight * 100
    : null;
  const scoreProgress = draft.scores.length > 0 ? scoredCriteria.length / draft.scores.length * 100 : 0;
  const updateScore = (index: number, changes: Partial<RecordedInterviewScorecardRequest["scores"][number]>) => {
    setDraftOverride((current) => {
      const base = current ?? (query.data ? scorecardDraft(query.data) : null);
      if (!base) return null;
      const scores = base.scores.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item);
      const questionScores = invitation.questionScoringEnabled
        ? base.questionScores.map((item) => base.scores[index]?.competencyName === `Question ${item.questionNumber}`
          ? { ...item, score: changes.score === undefined ? item.score : changes.score, feedback: changes.feedback ?? item.feedback }
          : item)
        : base.questionScores;
      return { ...base, scores, questionScores };
    });
  };
  const applyAiSuggestions = () => {
    if (!analysis) return;
    const suggestions = new Map(analysis.proposals.map((proposal) => [proposal.competencyName, proposal]));
    const appliedCount = draft.scores.filter((score) => suggestions.has(score.competencyName)).length;
    const supportedRecommendations = ["Strong Hire", "Hire", "Hold", "No Hire"];
    setDraftOverride((current) => {
      const base = current ?? scorecardDraft(query.data!);
      return {
        ...base,
        scores: base.scores.map((item) => {
          const suggestion = suggestions.get(item.competencyName);
          return suggestion
            ? { ...item, score: suggestion.score, feedback: suggestion.feedback }
            : item;
        }),
        questionScores: invitation.questionScoringEnabled
          ? base.questionScores.map((item) => {
            const suggestion = suggestions.get(`Question ${item.questionNumber}`);
            return suggestion
              ? { ...item, score: suggestion.score, feedback: suggestion.feedback }
              : item;
          })
          : base.questionScores,
        overallFeedback: analysis.overallFeedbackSuggestion || base.overallFeedback,
        recommendation: supportedRecommendations.includes(analysis.recommendationSuggestion)
          ? analysis.recommendationSuggestion
          : base.recommendation,
      };
    });
    toast.info(`AI suggestions applied to ${appliedCount} scoring criteria and available overall feedback. Review the draft before saving.`);
  };
  const scoreFields = (index: number) => {
    const score = draft.scores[index];
    const criterion = query.data.scores[index];
    const suggestion = analysis?.proposals.find((item) => item.competencyName === score.competencyName);
    return <div className="space-y-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">Weight {criterion?.weight} · Maximum {criterion?.maxScore}</p>
        <span className="text-sm font-medium tabular-nums">{score.score ?? "—"} / {criterion?.maxScore}</span>
      </div>
      <label className="grid gap-1 text-xs text-muted-foreground">Score<input aria-label={`${score.competencyName} score`} className="h-9 w-24 rounded-md border bg-background px-2 text-sm text-foreground" type="number" min="0" max={criterion?.maxScore} step="0.5" disabled={locked} value={score.score ?? ""} onChange={(event) => updateScore(index, { score: event.target.value === "" ? null : Number(event.target.value) })} /></label>
      {suggestion && <div className="space-y-2 rounded-lg border bg-slate-50 p-3 dark:bg-slate-900">
        <p className="text-sm font-medium">AI suggestion: {suggestion.score} / {criterion?.maxScore}</p>
        {suggestion.feedback && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{suggestion.feedback}</p>}
        {!locked && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => updateScore(index, { score: suggestion.score, feedback: suggestion.feedback })}>
          <BrainCircuit className="mr-2 size-4" />Apply AI suggestion
        </Button>}
      </div>}
      <label className="grid gap-1 text-sm">Feedback<textarea aria-label={`${score.competencyName} feedback`} className="min-h-20 rounded-md border bg-background p-2" maxLength={2000} disabled={locked} value={score.feedback} onChange={(event) => updateScore(index, { feedback: event.target.value })} /></label>
    </div>;
  };
  const questionScoreIndexes = new Set(invitation.questionScoringEnabled
    ? invitation.questions.map((_, index) => draft.scores.findIndex((score) => score.competencyName === `Question ${index + 1}`)).filter((index) => index >= 0)
    : []);

  return <>
  <Card className="overflow-hidden rounded-2xl shadow-sm">
    <CardHeader className="border-b bg-slate-50/80 dark:bg-slate-900/50"><CardTitle>Student answers and review</CardTitle><CardDescription>{query.data.publishedAt ? `Published ${dateLabel(query.data.publishedAt)}` : query.data.submittedAt ? "Submitted and ready to publish" : "Review each answer, save a draft, then complete and publish your review."}</CardDescription></CardHeader>
    <CardContent className="space-y-5">
      {!locked && <div className="flex flex-col gap-3 rounded-xl border bg-slate-50 p-4 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">AI scoring suggestions</p>
          <p className="text-sm text-muted-foreground">AI only suggests scores and feedback. Choose whether to apply them and review your draft before saving.</p>
        </div>
        <Button
          type="button"
          className="shrink-0"
          disabled={busy || isAnalyzing || aiProcessing || (!hasAiSuggestions && !canGenerateAi)}
          onClick={hasAiSuggestions ? applyAiSuggestions : onAnalyze}
        >
          <BrainCircuit className="mr-2 size-4" />{hasAiSuggestions
            ? "Apply AI suggestions to all"
            : aiProcessing ? "AI analysis processing…"
              : canGenerateAi ? "Generate AI suggestions"
                : "AI suggestions unavailable"}
        </Button>
      </div>}
      <div className="space-y-3 rounded-xl border bg-slate-50 p-4 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-sm font-medium">Weighted score so far</p><p className="text-xs text-muted-foreground">Calculated from criteria scored so far</p></div>
          <p className="text-2xl font-semibold tabular-nums">{weightedPercent == null ? "—" : `${weightedPercent.toFixed(1)}%`}</p>
        </div>
        <div role="progressbar" aria-label="Scorecard completion" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(scoreProgress)} className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
          <div className="h-full rounded-full bg-slate-900 transition-[width] duration-300 motion-reduce:transition-none dark:bg-slate-100" style={{ width: `${scoreProgress}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">{scoredCriteria.length} of {draft.scores.length} competencies scored</p>
      </div>
      <div className="space-y-3">
        {invitation.questions.length > 0 ? invitation.questions.map((question, index) => {
          const questionNumber = index + 1;
          const scoreIndex = invitation.questionScoringEnabled
            ? draft.scores.findIndex((score) => score.competencyName === `Question ${questionNumber}`)
            : -1;
          const isOpen = openQuestion === questionNumber;
          const score = scoreIndex >= 0 ? draft.scores[scoreIndex] : null;
          const maximum = scoreIndex >= 0 ? query.data.scores[scoreIndex]?.maxScore : null;
          return <article key={questionNumber} aria-label={`Question ${questionNumber} review`} className="overflow-hidden rounded-xl border transition-colors duration-200 hover:border-slate-400 motion-reduce:transition-none">
            <button type="button" aria-expanded={isOpen} aria-controls={`question-review-${invitationId}-${questionNumber}`} onClick={() => setOpenQuestion(isOpen ? null : questionNumber)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-slate-900">
              <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Question {questionNumber}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{question}</span></span>
              {score && <span className="shrink-0 text-sm font-medium tabular-nums">{score.score ?? "—"} / {maximum}</span>}
              <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen && <div id={`question-review-${invitationId}-${questionNumber}`} className="space-y-3 border-t p-4 animate-in fade-in duration-200 motion-reduce:animate-none">
              <RecordedInterviewAnswerEvidence invitation={invitation} analysis={analysis} question={question} questionNumber={questionNumber} />
              {scoreIndex >= 0 && scoreFields(scoreIndex)}
            </div>}
          </article>;
        }) : <p className="rounded-lg border p-3 text-sm text-muted-foreground">No questions were saved for this interview.</p>}
      </div>
      {draft.scores.some((_, index) => !questionScoreIndexes.has(index)) && <div className="space-y-3">
        <h3 className="font-medium">Scoring criteria</h3>
        {draft.scores.map((score, index) => questionScoreIndexes.has(index) ? null : (
          <section key={score.competencyName} className="space-y-3 rounded-xl border p-4">
            <p className="font-medium">{score.competencyName}</p>
            {query.data.scores[index]?.competencyDescription && <p className="text-sm text-muted-foreground">{query.data.scores[index].competencyDescription}</p>}
            {scoreFields(index)}
          </section>
        ))}
      </div>}
      <label className="grid gap-1 text-sm">Recommendation<select className="h-10 rounded-md border bg-background px-3" disabled={locked} value={draft.recommendation} onChange={(event) => setDraftOverride({ ...draft, recommendation: event.target.value })}><option value="">Select a recommendation</option><option value="Strong Hire">Strong Hire</option><option value="Hire">Hire</option><option value="Hold">Hold</option><option value="No Hire">No Hire</option></select></label>
      <label className="grid gap-1 text-sm">Overall feedback<textarea className="min-h-28 rounded-md border bg-background p-3" maxLength={5000} disabled={locked} value={draft.overallFeedback} onChange={(event) => setDraftOverride({ ...draft, overallFeedback: event.target.value })} placeholder="Summarize strengths, growth areas, and next steps." /></label>
      <label className="grid gap-1 text-sm">Private reviewer notes<textarea className="min-h-20 rounded-md border bg-background p-3" maxLength={10000} disabled={locked} value={draft.privateNotes} onChange={(event) => setDraftOverride({ ...draft, privateNotes: event.target.value })} placeholder="Only reviewers can see these notes." /></label>
      {!locked ? <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => saveMutation.mutate(false)}><Save className="mr-2 size-4" />Save draft</Button><Button disabled={busy} onClick={() => setConfirmAction("submit")}><Send className="mr-2 size-4" />Complete review</Button></div> : <div className="flex flex-wrap items-center gap-2">
        {query.data.publishedAt ? <p className="rounded-lg border bg-slate-50 p-3 text-sm dark:bg-slate-900">Feedback is visible to the student.</p> : canPublish ? <Button disabled={busy} onClick={() => setConfirmAction("publish")}><Send className="mr-2 size-4" />Publish feedback to student</Button> : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Review complete. A user with publish permission can share it with the student.</p>}
        {canManage && <Button variant="outline" disabled={busy} onClick={() => setConfirmAction("reopen")}><RotateCcw className="mr-2 size-4" />Reopen for revision</Button>}
      </div>}
    </CardContent>
  </Card>
  <Dialog
    open={confirmAction != null}
    onOpenChange={(open) => {
      if (!open && !busy) setConfirmAction(null);
    }}
  >
    <DialogContent showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>{confirmAction === "submit" ? "Complete this review?" : confirmAction === "reopen" ? "Reopen this scorecard?" : "Publish feedback to student?"}</DialogTitle>
        <DialogDescription>
          {confirmAction === "submit"
            ? "This completes reviewer scoring but does not publish the result to the student. A manager can reopen it for revision later."
            : confirmAction === "reopen"
              ? "The scorecard will become editable and any published feedback will be withdrawn until it is reviewed and published again. This action is recorded in the audit history."
              : "The student will see the overall and question-level feedback. Private reviewer notes will remain hidden."}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} onClick={() => setConfirmAction(null)}>Cancel</Button>
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            const action = confirmAction;
            setConfirmAction(null);
            if (action === "submit") saveMutation.mutate(true);
            if (action === "publish") publishMutation.mutate();
            if (action === "reopen") reopenMutation.mutate();
          }}
        >
          {busy
            ? confirmAction === "submit" ? "Completing…" : confirmAction === "reopen" ? "Reopening…" : "Publishing…"
            : confirmAction === "submit" ? "Complete review" : confirmAction === "reopen" ? "Reopen scorecard" : "Publish feedback"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
  </>;
}
