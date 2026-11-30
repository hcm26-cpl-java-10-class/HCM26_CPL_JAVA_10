import { mockInterviewApi, type RecordedInterviewInvitation } from "@/api/features/mock-interviews.api";
import { MainLayout } from "@/components/layout/MainLayout";
import { usePermissions } from "@/hooks/usePermissions";
import ConfirmDialog from "@/components/ui/confirmdialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { RecordedInterviewScorecard, RecordedInterviewScorecardRequest } from "@/types/features/mock-interviews";
import { ADMIN_ROLE, normalizeRole } from "@/utils/rbac.utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, LoaderCircle, Save, Send, Video } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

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
  const { hasPermission, activeRole } = usePermissions();
  const canPublish = hasPermission("INTERVIEW_PUBLISH") || hasPermission("INTERVIEW_MANAGE");
  const canDeleteVideo = normalizeRole(activeRole) === ADMIN_ROLE && hasPermission("INTERVIEW_MANAGE");
  const [video, setVideo] = useState<{ id: number; url: string } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RecordedInterviewInvitation | null>(null);
  const invitationsQuery = useQuery({ queryKey: ["mock-interviews", "recorded"], queryFn: mockInterviewApi.getRecordedInterviewInvitations });
  const rows: RecordedInterviewInvitation[] = invitationsQuery.data ?? [];
  const selectedInvitation = rows.find((row) => row.id === selectedId);

  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url); }, [video]);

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

  async function openReview(id: number) {
    setSelectedId(id);
    try {
      if (video) URL.revokeObjectURL(video.url);
      const blob = await mockInterviewApi.getRecordedInterviewVideo(id);
      setVideo({ id, url: URL.createObjectURL(blob) });
    } catch {
      setVideo(null);
      toast.error("The video is unavailable. You can still review or publish a saved scorecard.");
    }
  }

  return (
    <MainLayout pathName={{ interviews: "Mock Interviews", recordings: "Recorded interviews" }}>
      <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
        <Button variant="ghost" className="-ml-3" asChild><Link to="/interviews"><ArrowLeft className="mr-2 size-4" />Back to Mock Interviews</Link></Button>
        <header>
          <h1 className="text-2xl font-semibold tracking-tight">Recorded interviews</h1>
          <p className="mt-1 text-sm text-muted-foreground">Track invitations, review submitted videos, score each competency and publish feedback. Videos are deleted 30 days after submission.</p>
        </header>

        <Card className="rounded-2xl">
          <CardHeader><CardTitle>Invitations and submissions</CardTitle><CardDescription>Review a submission to watch its video and complete its saved rubric.</CardDescription></CardHeader>
          <CardContent>
            {invitationsQuery.isPending ? <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading invitations…</p> : invitationsQuery.isError ? <div role="alert" className="space-y-3"><p>Could not load recorded interviews.</p><Button variant="outline" onClick={() => void invitationsQuery.refetch()}>Retry</Button></div> : rows.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No recorded interview invitations yet.</p> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead><tr className="border-b text-muted-foreground"><th className="p-3 font-medium">Recipient</th><th className="p-3 font-medium">Format</th><th className="p-3 font-medium">Status</th><th className="p-3 font-medium">Submitted</th><th className="p-3 font-medium">Video expires</th><th className="p-3 font-medium">Feedback</th><th className="p-3 font-medium">Actions</th></tr></thead><tbody>
                {rows.map((row) => <tr key={row.id} className="border-b last:border-0"><td className="p-3"><p className="font-medium">{row.recipientName}</p><p className="text-xs text-muted-foreground">{row.recipientEmail}</p></td><td className="p-3">{row.interviewTypeName}</td><td className="p-3"><Badge variant="outline" className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200">{row.status === "SUBMITTED" && !row.videoAvailable ? "SUBMITTED · VIDEO DELETED" : row.status}</Badge></td><td className="p-3">{dateLabel(row.submittedAt)}</td><td className="p-3">{dateLabel(row.videoExpiresAt)}</td><td className="p-3">{row.feedbackPublished ? "Published" : row.scorecardSubmitted ? "Ready to publish" : row.status === "SUBMITTED" ? "Needs review" : "—"}</td><td className="p-3"><div className="flex flex-wrap gap-2">{row.status === "SUBMITTED" && <Button size="sm" variant={selectedId === row.id ? "default" : "outline"} onClick={() => void openReview(row.id)}><Video className="mr-2 size-4" />{row.scorecardSubmitted ? "Review feedback" : "Review & score"}</Button>}{canDeleteVideo && row.videoAvailable && <Button size="sm" variant="outline" onClick={() => setDeleteTarget(row)}>Delete video</Button>}{row.status !== "SUBMITTED" && <span className="text-muted-foreground">Waiting for submission</span>}</div></td></tr>)}
              </tbody></table></div>
            )}
          </CardContent>
        </Card>

        {selectedId != null && <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
          <Card className="rounded-2xl">
            <CardHeader><CardTitle>Video review</CardTitle><CardDescription>Recording #{selectedId}. The student can see feedback only after you publish it.</CardDescription></CardHeader>
            <CardContent>{video?.id === selectedId ? <div className="space-y-3"><video className="max-h-[70vh] w-full rounded-xl bg-black" controls src={video.url} /><a className="inline-flex items-center text-sm underline underline-offset-4" href={video.url} target="_blank" rel="noreferrer">Open video in new tab <ExternalLink className="ml-1 size-3" /></a></div> : <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">{selectedInvitation?.status === "SUBMITTED" && !selectedInvitation.videoAvailable ? "An Admin deleted this video. The submission and scorecard remain on record." : "Video preview is unavailable or expired. The scorecard remains available for reviewing saved work."}</p>}</CardContent>
          </Card>
          <RecordedInterviewScorecardEditor key={selectedId} invitationId={selectedId} canPublish={canPublish} onPublished={() => void invitationsQuery.refetch()} />
        </div>}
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
    </MainLayout>
  );
}

function RecordedInterviewScorecardEditor({ invitationId, canPublish, onPublished }: { invitationId: number; canPublish: boolean; onPublished: () => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["mock-interviews", "recorded-scorecard", invitationId],
    queryFn: () => mockInterviewApi.getRecordedInterviewScorecard(invitationId),
  });
  const [draftOverride, setDraftOverride] = useState<RecordedInterviewScorecardRequest | null>(null);
  const [confirmAction, setConfirmAction] = useState<"submit" | "publish" | null>(null);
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
  const updateScore = (index: number, changes: Partial<RecordedInterviewScorecardRequest["scores"][number]>) => {
    setDraftOverride((current) => {
      const base = current ?? (query.data ? scorecardDraft(query.data) : null);
      return base ? { ...base, scores: base.scores.map((item, itemIndex) => itemIndex === index ? { ...item, ...changes } : item) } : null;
    });
  };

  return <>
  <Card className="rounded-2xl">
    <CardHeader><CardTitle>Interview scorecard</CardTitle><CardDescription>{query.data.publishedAt ? `Published ${dateLabel(query.data.publishedAt)}` : query.data.submittedAt ? "Submitted and ready to publish" : "Save a draft, then submit and publish when review is complete."}</CardDescription></CardHeader>
    <CardContent className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-50 p-4 dark:bg-slate-900"><div><p className="text-sm font-medium">Weighted score so far</p><p className="text-xs text-muted-foreground">Calculated from criteria scored so far</p></div><p className="text-2xl font-semibold tabular-nums">{weightedPercent == null ? "—" : `${weightedPercent.toFixed(1)}%`}</p><p className="w-full text-xs text-muted-foreground">{scoredCriteria.length} of {draft.scores.length} competencies scored</p></div>
      {draft.scores.map((score, index) => <section key={score.competencyName} className="space-y-3 rounded-xl border p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-medium">{score.competencyName}</h3><p className="text-xs text-muted-foreground">Weight {query.data.scores[index]?.weight} · Maximum {query.data.scores[index]?.maxScore}</p>{query.data.scores[index]?.competencyDescription && <p className="mt-1 text-sm text-muted-foreground">{query.data.scores[index].competencyDescription}</p>}</div>
          <label className="grid gap-1 text-xs text-muted-foreground">Score<input aria-label={`${score.competencyName} score`} className="h-9 w-24 rounded-md border bg-background px-2 text-sm text-foreground" type="number" min="0" max={query.data.scores[index]?.maxScore} step="0.5" disabled={locked} value={score.score ?? ""} onChange={(event) => updateScore(index, { score: event.target.value === "" ? null : Number(event.target.value) })} /></label>
        </div>
        <label className="grid gap-1 text-sm">Feedback<textarea className="min-h-20 rounded-md border bg-background p-2" maxLength={2000} disabled={locked} value={score.feedback} onChange={(event) => updateScore(index, { feedback: event.target.value })} /></label>
      </section>)}
      <label className="grid gap-1 text-sm">Recommendation<select className="h-10 rounded-md border bg-background px-3" disabled={locked} value={draft.recommendation} onChange={(event) => setDraftOverride({ ...draft, recommendation: event.target.value })}><option value="">Select a recommendation</option><option value="Strong Hire">Strong Hire</option><option value="Hire">Hire</option><option value="Hold">Hold</option><option value="No Hire">No Hire</option></select></label>
      <label className="grid gap-1 text-sm">Overall feedback<textarea className="min-h-28 rounded-md border bg-background p-3" maxLength={5000} disabled={locked} value={draft.overallFeedback} onChange={(event) => setDraftOverride({ ...draft, overallFeedback: event.target.value })} placeholder="Summarize strengths, growth areas, and next steps." /></label>
      <label className="grid gap-1 text-sm">Private reviewer notes<textarea className="min-h-20 rounded-md border bg-background p-3" maxLength={10000} disabled={locked} value={draft.privateNotes} onChange={(event) => setDraftOverride({ ...draft, privateNotes: event.target.value })} placeholder="Only reviewers can see these notes." /></label>
      {!locked ? <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={() => saveMutation.mutate(false)}><Save className="mr-2 size-4" />Save draft</Button><Button disabled={busy} onClick={() => setConfirmAction("submit")}><Send className="mr-2 size-4" />Submit scorecard</Button></div> : query.data.publishedAt ? <p className="rounded-lg border bg-slate-50 p-3 text-sm dark:bg-slate-900">Feedback is visible to the student.</p> : canPublish ? <Button disabled={busy} onClick={() => setConfirmAction("publish")}><Send className="mr-2 size-4" />Publish feedback to student</Button> : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Scorecard submitted. A user with publish permission can share it with the student.</p>}
    </CardContent>
  </Card>
  <ConfirmDialog
    open={confirmAction != null}
    title={confirmAction === "submit" ? "Submit and lock scorecard?" : "Publish feedback to student?"}
    description={confirmAction === "submit"
      ? "After submission, this scorecard cannot be edited. Check all competency scores and feedback before you continue."
      : "The student will see the overall and competency feedback. Private reviewer notes will remain hidden."}
    confirmLabel={confirmAction === "submit" ? "Submit scorecard" : "Publish feedback"}
    loadingLabel={confirmAction === "submit" ? "Submitting…" : "Publishing…"}
    destructive={false}
    loading={busy}
    onCancel={() => setConfirmAction(null)}
    onConfirm={() => {
      const action = confirmAction;
      setConfirmAction(null);
      if (action === "submit") saveMutation.mutate(true);
      if (action === "publish") publishMutation.mutate();
    }}
  />
  </>;
}
