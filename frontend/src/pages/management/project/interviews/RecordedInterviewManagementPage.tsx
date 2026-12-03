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
  const canDeleteVideo = normalizeRole(activeRole) === ADMIN_ROLE && hasPermission("INTERVIEW_MANAGE");
  const [video, setVideo] = useState<{ id: number; url: string } | null>(null);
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
  const selectedInvitation = rows.find((row) => row.id === selectedId);
  const selectedVideoAvailable = selectedInvitation?.videoAvailable;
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
        setVideo(null);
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
        setVideo(null);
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
  const analyzeMutation = useMutation({
    mutationFn: (id: number) => mockInterviewApi.analyzeRecordedInterview(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] });
      toast.success("AI analysis queued", {
        description: "The transcript and reviewer suggestions will appear here when processing finishes.",
      });
    },
    onError: (error: unknown) => toast.error(describeApiError(error).message),
  });

  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);

  useEffect(() => {
    if (selectedId == null || !selectedVideoAvailable) return;

    let active = true;
    void mockInterviewApi.getRecordedInterviewVideo(selectedId)
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        setVideo({ id: selectedId, url });
      })
      .catch(() => {
        if (!active) return;
        setVideo(null);
        toast.error("The video is unavailable. You can still review or publish a saved scorecard.");
      });

    return () => { active = false; };
  }, [selectedId, selectedVideoAvailable]);

  const deleteVideoMutation = useMutation({
    mutationFn: (id: number) => mockInterviewApi.deleteRecordedInterviewVideo(id),
    onSuccess: async (_, id) => {
      await queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] });
      if (video?.id === id) {
        URL.revokeObjectURL(video.url);
        setVideo(null);
      }
      setDeleteTarget(null);
      toast.success("Video deleted. The invitation and scorecard are preserved.");
    },
    onError: () => toast.error("Could not delete the video. Refresh the list and try again."),
  });

  function openReview(id: number) {
    setVideo(null);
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
                          <tr>{["#", "Recipient", "Interview", "Reviewer", "Status", "Submitted", "Video expires", "Feedback", "Actions"].map((label) => <th key={label} className="p-3 font-medium">{label}</th>)}</tr>
                        </thead>
                        <tbody>
                          {visibleRows.map((row, index) => (
                            <tr key={row.id} className={`border-t transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/50 ${selectedId === row.id ? "bg-slate-50 dark:bg-slate-900/70" : ""}`}>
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
              </div>
            </div>
            <dl className="relative mt-5 grid gap-3 border-t border-white/10 pt-4 text-sm sm:grid-cols-3">
              <div><dt className="text-slate-400">Submitted</dt><dd className="mt-1 font-medium">{dateLabel(selectedInvitation.submittedAt)}</dd></div>
              <div><dt className="text-slate-400">Reviewer</dt><dd className="mt-1 font-medium">{selectedInvitation.assignedReviewerName ?? "Invitation creator"}</dd></div>
              <div><dt className="text-slate-400">Video expires</dt><dd className="mt-1 font-medium">{dateLabel(selectedInvitation.videoExpiresAt)}</dd></div>
            </dl>
          </header>
          <RecordedInterviewAnalysisPanel
            invitation={selectedInvitation}
            analysis={analysisQuery.data}
            isLoading={analysisQuery.isFetching}
            isError={analysisQuery.isError}
            isAnalyzing={analyzeMutation.isPending}
            onAnalyze={() => analyzeMutation.mutate(selectedId)}
            onRetry={() => void analysisQuery.refetch()}
          />
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
            <div className="space-y-5">
              <Card className="rounded-2xl">
                <CardHeader><CardTitle>Video review</CardTitle><CardDescription>Recording #{selectedId}. The student can see feedback only after you publish it.</CardDescription></CardHeader>
                <CardContent>{video?.id === selectedId ? <div className="space-y-3"><video className="max-h-[70vh] w-full rounded-xl bg-black" controls src={video.url} /><a className="inline-flex items-center text-sm underline underline-offset-4" href={video.url} target="_blank" rel="noreferrer">Open video in new tab <ExternalLink className="ml-1 size-3" /></a></div> : <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">{selectedInvitation?.status === "SUBMITTED" && !selectedInvitation.videoAvailable ? "An Admin deleted this video. The submission and scorecard remain on record." : "Video preview is unavailable or expired. The scorecard remains available for reviewing saved work."}</p>}</CardContent>
              </Card>
              {analysisQuery.data && <RecordedInterviewTranscriptPanel analysis={analysisQuery.data} />}
            </div>
            <RecordedInterviewScorecardEditor key={selectedId} invitationId={selectedId} canPublish={canPublish} analysis={analysisQuery.data} onPublished={() => void invitationsQuery.refetch()} />
          </div>
            </div>}
          </>
        )}
      </main>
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

function RecordedInterviewAnalysisPanel({
  invitation,
  analysis,
  isLoading,
  isError,
  isAnalyzing,
  onAnalyze,
  onRetry,
}: {
  invitation: RecordedInterviewInvitation;
  analysis?: RecordedInterviewAnalysis;
  isLoading: boolean;
  isError: boolean;
  isAnalyzing: boolean;
  onAnalyze: () => void;
  onRetry: () => void;
}) {
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><BrainCircuit className="size-5" />AI analysis and scoring suggestions</CardTitle>
        <CardDescription>AI output is advisory only. Review its suggestions alongside the video and transcript, then enter and approve the final scorecard yourself.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {analysis ? <>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-50 p-4 dark:bg-slate-900">
            <p className="text-sm">Model: {analysis.model} · Analyzed {dateLabel(analysis.analyzedAt)}</p>
            <Badge variant="outline" className="border-slate-300 dark:border-slate-700">Screen interruptions: {analysis.focusViolationCount}</Badge>
          </div>
          {analysis.proposals.length > 0 ? (
            <details className="group rounded-xl border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 font-medium [&::-webkit-details-marker]:hidden">
                <span>AI scoring proposals ({analysis.proposals.length})</span>
                <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="space-y-2 border-t p-4">
                {analysis.proposals.map((proposal, index) => (
                  <article key={`${proposal.competencyName}-${index}`} className="rounded-xl border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium">{proposal.competencyName}</p>
                      <Badge variant="outline" className="border-slate-300 dark:border-slate-700">Question {proposal.questionNumber} · {proposal.score}/{proposal.maxScore} · {proposal.confidence} confidence</Badge>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{proposal.feedback}</p>
                  </article>
                ))}
              </div>
            </details>
          ) : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Gemini returned no score proposals. Review the transcript and score manually.</p>}
          {(analysis.overallFeedbackSuggestion || analysis.recommendationSuggestion) && (
            <div className="space-y-2 rounded-xl border bg-slate-50 p-4 dark:bg-slate-900">
              <h3 className="font-medium">Overall AI suggestions</h3>
              {analysis.recommendationSuggestion && <p className="text-sm"><span className="font-medium">Recommendation:</span> {analysis.recommendationSuggestion}</p>}
              {analysis.overallFeedbackSuggestion && <p className="whitespace-pre-wrap text-sm"><span className="font-medium">Feedback:</span> {analysis.overallFeedbackSuggestion}</p>}
            </div>
          )}
        </> : isLoading ? (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading saved analysis…</p>
        ) : isError ? (
          <div role="alert" className="space-y-2 text-sm"><p>Saved AI analysis could not be loaded.</p><Button size="sm" variant="outline" onClick={onRetry}>Retry</Button></div>
        ) : invitation.aiAnalysisStatus === "QUEUED"
          || invitation.aiAnalysisStatus === "PROCESSING"
          || invitation.aiAnalysisStatus === "RETRY_WAIT" ? (
          <div role="status" className="flex items-start gap-3 rounded-xl border p-4">
            <LoaderCircle className="mt-0.5 size-4 animate-spin" />
            <div>
              <p className="text-sm font-medium">
                {invitation.aiAnalysisStatus === "RETRY_WAIT"
                  ? "AI analysis will retry automatically."
                  : invitation.aiAnalysisStatus === "QUEUED"
                    ? "AI analysis is queued."
                    : "AI is processing the recording."}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Attempt {invitation.aiAnalysisAttempts} of 3. This panel updates when a transcript is ready.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-dashed p-4">
            <p className="text-sm text-muted-foreground">
              {invitation.aiAnalysisStatus === "NOT_CONSENTED"
                ? "The student did not opt in to AI processing. Review the recording and score manually while the video is available."
                : invitation.aiAnalysisStatus === "FAILED"
                  ? `${invitation.aiAnalysisError ?? "AI analysis could not be completed."} ${invitation.videoAvailable ? "You can retry it." : "The video is no longer available for a retry."}`
                  : invitation.videoAvailable
                    ? "AI transcription and reviewer-only scoring suggestions will be generated automatically after submission. You can also queue or retry the analysis here."
                    : "No transcript is saved and the video is unavailable, so AI analysis cannot be generated."}
            </p>
            {!invitation.transcriptAvailable && invitation.videoAvailable
              && invitation.aiAnalysisStatus !== "NOT_CONSENTED" && (
              <Button onClick={onAnalyze} disabled={isAnalyzing}>
                <BrainCircuit className="mr-2 size-4" />{isAnalyzing
                  ? "Queueing analysis…"
                  : invitation.aiAnalysisStatus === "FAILED" ? "Retry AI analysis" : "Queue AI analysis"}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RecordedInterviewTranscriptPanel({ analysis }: { analysis: RecordedInterviewAnalysis }) {
  const [openQuestionNumber, setOpenQuestionNumber] = useState<number | null>(
    analysis.transcripts[0]?.questionNumber ?? null,
  );

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle>Student answers</CardTitle>
        <CardDescription>AI-generated transcript of the student’s spoken answers.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {analysis.transcripts.length > 0 ? analysis.transcripts.map((transcript) => (
          <article key={transcript.questionNumber} className="overflow-hidden rounded-xl border">
            <button
              type="button"
              aria-expanded={openQuestionNumber === transcript.questionNumber}
              aria-controls={`recorded-interview-answer-${transcript.questionNumber}`}
              className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors duration-150 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none dark:hover:bg-slate-900"
              onClick={() => setOpenQuestionNumber((current) =>
                current === transcript.questionNumber ? null : transcript.questionNumber,
              )}
            >
              <span className="min-w-0">
                <span className="block font-medium">Question {transcript.questionNumber}</span>
                <span className="mt-1 block truncate text-sm text-muted-foreground">{transcript.question}</span>
              </span>
              <ChevronDown className={`size-4 shrink-0 transition-transform duration-150 motion-reduce:transition-none ${openQuestionNumber === transcript.questionNumber ? "rotate-180" : ""}`} />
            </button>
            {openQuestionNumber === transcript.questionNumber && (
              <div id={`recorded-interview-answer-${transcript.questionNumber}`} className="space-y-2 border-t p-4">
                <p className="whitespace-pre-wrap text-sm leading-6">{transcript.answer || "No answer could be transcribed."}</p>
                {!transcript.speechDetected && <p className="text-xs text-muted-foreground">{transcript.reviewNote || "No speech was confidently detected for this answer."}</p>}
              </div>
            )}
          </article>
        )) : (
          <p className="rounded-lg border p-3 text-sm text-muted-foreground">No answers could be transcribed.</p>
        )}
      </CardContent>
    </Card>
  );
}

function RecordedInterviewScorecardEditor({ invitationId, canPublish, analysis, onPublished }: { invitationId: number; canPublish: boolean; analysis?: RecordedInterviewAnalysis; onPublished: () => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["mock-interviews", "recorded-scorecard", invitationId],
    queryFn: () => mockInterviewApi.getRecordedInterviewScorecard(invitationId),
  });
  const [draftOverride, setDraftOverride] = useState<RecordedInterviewScorecardRequest | null>(null);
  const [confirmAction, setConfirmAction] = useState<"submit" | "publish" | null>(null);
  const [openScoreIndex, setOpenScoreIndex] = useState<number | null>(0);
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

  if (query.isPending) return <Card><CardContent className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" />Loading scorecard…</CardContent></Card>;
  if (query.isError || !query.data || !draft) return <Card><CardContent className="space-y-3 p-6" role="alert"><p>Could not load the scoring rubric for this recording.</p><Button variant="outline" onClick={() => void query.refetch()}>Retry</Button></CardContent></Card>;

  const locked = Boolean(query.data.submittedAt || query.data.publishedAt);
  const busy = saveMutation.isPending || publishMutation.isPending;
  const hasAiSuggestions = Boolean(analysis && (
    analysis.proposals.length > 0
    || analysis.overallFeedbackSuggestion
    || analysis.recommendationSuggestion
  ));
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
      return base ? { ...base, scores: base.scores.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item) } : null;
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
        overallFeedback: analysis.overallFeedbackSuggestion || base.overallFeedback,
        recommendation: supportedRecommendations.includes(analysis.recommendationSuggestion)
          ? analysis.recommendationSuggestion
          : base.recommendation,
      };
    });
    toast.info(`AI suggestions applied to ${appliedCount} scoring criteria and available overall feedback. Review the draft before saving.`);
  };

  return <>
  <Card className="rounded-2xl">
    <CardHeader><CardTitle>Interview scorecard</CardTitle><CardDescription>{query.data.publishedAt ? `Published ${dateLabel(query.data.publishedAt)}` : query.data.submittedAt ? "Submitted and ready to publish" : "Save a draft, then submit and publish when review is complete."}</CardDescription></CardHeader>
    <CardContent className="space-y-5">
      {hasAiSuggestions && !locked && <div className="flex flex-col gap-3 rounded-xl border bg-slate-50 p-4 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-medium">AI scoring suggestions</p>
          <p className="text-sm text-muted-foreground">Apply available scores, criterion feedback, and overall feedback to the draft at once. Review before saving.</p>
        </div>
        <Button type="button" className="shrink-0" disabled={busy} onClick={applyAiSuggestions}>
          <BrainCircuit className="mr-2 size-4" />Apply AI suggestions to all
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
      {draft.scores.map((score, index) => (
      <section key={score.competencyName} className="overflow-hidden rounded-xl border">
        <button
          type="button"
          aria-expanded={openScoreIndex === index}
          aria-controls={`recorded-interview-score-${invitationId}-${index}`}
          className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors duration-150 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring motion-reduce:transition-none dark:hover:bg-slate-900"
          onClick={() => setOpenScoreIndex((current) => current === index ? null : index)}
        >
          <span className="min-w-0">
            <span className="block font-medium">{score.competencyName}</span>
            <span className="mt-1 block text-xs text-muted-foreground">Weight {query.data.scores[index]?.weight} · Maximum {query.data.scores[index]?.maxScore}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="text-sm tabular-nums">{score.score ?? "—"} / {query.data.scores[index]?.maxScore}</span>
            <ChevronDown className={`size-4 transition-transform duration-150 motion-reduce:transition-none ${openScoreIndex === index ? "rotate-180" : ""}`} />
          </span>
        </button>
        {openScoreIndex === index && (
          <div id={`recorded-interview-score-${invitationId}-${index}`} className="space-y-3 border-t p-4">
            {query.data.scores[index]?.competencyDescription && <p className="text-sm text-muted-foreground">{query.data.scores[index].competencyDescription}</p>}
            <label className="grid gap-1 text-xs text-muted-foreground">Score<input aria-label={`${score.competencyName} score`} className="h-9 w-24 rounded-md border bg-background px-2 text-sm text-foreground" type="number" min="0" max={query.data.scores[index]?.maxScore} step="0.5" disabled={locked} value={score.score ?? ""} onChange={(event) => updateScore(index, { score: event.target.value === "" ? null : Number(event.target.value) })} /></label>
            {analysis?.proposals.find((item) => item.competencyName === score.competencyName) && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-sm">AI suggestion: {analysis.proposals.find((item) => item.competencyName === score.competencyName)?.score} / {query.data.scores[index]?.maxScore}</p>
              </div>
            )}
            <label className="grid gap-1 text-sm">Feedback<textarea className="min-h-20 rounded-md border bg-background p-2" maxLength={2000} disabled={locked} value={score.feedback} onChange={(event) => updateScore(index, { feedback: event.target.value })} /></label>
          </div>
        )}
      </section>
      ))}
      <label className="grid gap-1 text-sm">Recommendation<select className="h-10 rounded-md border bg-background px-3" disabled={locked} value={draft.recommendation} onChange={(event) => setDraftOverride({ ...draft, recommendation: event.target.value })}><option value="">Select a recommendation</option><option value="Strong Hire">Strong Hire</option><option value="Hire">Hire</option><option value="Hold">Hold</option><option value="No Hire">No Hire</option></select></label>
      <label className="grid gap-1 text-sm">Overall feedback<textarea className="min-h-28 rounded-md border bg-background p-3" maxLength={5000} disabled={locked} value={draft.overallFeedback} onChange={(event) => setDraftOverride({ ...draft, overallFeedback: event.target.value })} placeholder="Summarize strengths, growth areas, and next steps." /></label>
      <label className="grid gap-1 text-sm">Private reviewer notes<textarea className="min-h-20 rounded-md border bg-background p-3" maxLength={10000} disabled={locked} value={draft.privateNotes} onChange={(event) => setDraftOverride({ ...draft, privateNotes: event.target.value })} placeholder="Only reviewers can see these notes." /></label>
      {!locked ? <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => saveMutation.mutate(false)}><Save className="mr-2 size-4" />Save draft</Button><Button disabled={busy} onClick={() => setConfirmAction("submit")}><Send className="mr-2 size-4" />Submit scorecard</Button></div> : query.data.publishedAt ? <p className="rounded-lg border bg-slate-50 p-3 text-sm dark:bg-slate-900">Feedback is visible to the student.</p> : canPublish ? <Button disabled={busy} onClick={() => setConfirmAction("publish")}><Send className="mr-2 size-4" />Publish feedback to student</Button> : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Scorecard submitted. A user with publish permission can share it with the student.</p>}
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
        <DialogTitle>{confirmAction === "submit" ? "Submit and lock scorecard?" : "Publish feedback to student?"}</DialogTitle>
        <DialogDescription>
          {confirmAction === "submit"
            ? "After submission, this scorecard cannot be edited. Check all competency scores and feedback before you continue."
            : "The student will see the overall and competency feedback. Private reviewer notes will remain hidden."}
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
          }}
        >
          {busy
            ? confirmAction === "submit" ? "Submitting…" : "Publishing…"
            : confirmAction === "submit" ? "Submit scorecard" : "Publish feedback"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
  </>;
}
