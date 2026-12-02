import { mockInterviewApi, type RecordedInterviewPublic } from "@/api/features/mock-interviews.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, CheckCircle2, CircleAlert, LoaderCircle, Mic, Square, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Link } from "react-router-dom";

export default function RecordedInterviewResponsePage() {
  const { token = "", invitationId } = useParams();
  const internalId = invitationId ? Number(invitationId) : null;
  const query = useQuery({
    queryKey: ["recorded-interview-response", token || internalId],
    queryFn: () => internalId != null
      ? mockInterviewApi.getMyRecordedInterview(internalId)
      : mockInterviewApi.getPublicRecordedInterview(token),
    enabled: internalId != null ? Number.isInteger(internalId) && internalId > 0 : token.length > 0,
    retry: false,
  });
  const [accepted, setAccepted] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [readyToSubmit, setReadyToSubmit] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const uploadQueueRef = useRef<Promise<void>>(Promise.resolve());
  const uploadErrorRef = useRef(false);
  const nextChunkRef = useRef(0);
  const previewChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const data = query.data as RecordedInterviewPublic | undefined;
  const backPath = internalId != null ? "/interviews" : "/";
  const backLabel = internalId != null ? "Back to my interviews" : "Back to home";

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  async function startRecording() {
    setError("");
    setReadyToSubmit(false);
    setElapsed(0);
    previewChunksRef.current = [];
    nextChunkRef.current = 0;
    uploadErrorRef.current = false;
    uploadQueueRef.current = Promise.resolve();
    let camera: MediaStream | null = null;
    try {
      camera = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: true,
      });
      if (internalId != null) await mockInterviewApi.consentToMyRecordedInterview(internalId);
      else await mockInterviewApi.consentToRecordedInterview(token);
      streamRef.current = camera;
      setStream(camera);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm";
      const recorder = new MediaRecorder(camera, { mimeType });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        const index = nextChunkRef.current++;
        previewChunksRef.current.push(event.data);
        uploadQueueRef.current = uploadQueueRef.current
          .then(() => internalId != null
            ? mockInterviewApi.uploadMyRecordedInterviewChunk(internalId, index, event.data)
            : mockInterviewApi.uploadRecordedInterviewChunk(token, index, event.data))
          .catch(() => { uploadErrorRef.current = true; });
      };
      recorder.onstop = async () => {
        camera?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setStream(null);
        setRecording(false);
        setUploading(true);
        await uploadQueueRef.current;
        setUploading(false);
        const localPreview = new Blob(previewChunksRef.current, { type: "video/webm" });
        setPreviewUrl(URL.createObjectURL(localPreview));
        if (uploadErrorRef.current) {
          setError("One or more video segments could not be uploaded. Start a new recording and try again.");
        } else if (nextChunkRef.current > 0) {
          setReadyToSubmit(true);
        } else {
          setError("No video was recorded. Please try again.");
        }
      };
      recorder.start(5000);
      setRecording(true);
    } catch (cause) {
      camera?.getTracks().forEach((track) => track.stop());
      setStream(null);
      const name = (cause as { name?: string })?.name;
      setError(name === "NotAllowedError" || name === "PermissionDeniedError"
        ? "Camera and microphone permission is required to record your answers."
        : "Could not start the recording. Check your camera, microphone, and network, then try again.");
    }
  }

  async function submitRecording() {
    setError("");
    setUploading(true);
    try {
      if (internalId != null) await mockInterviewApi.submitMyRecordedInterview(internalId);
      else await mockInterviewApi.submitRecordedInterview(token);
      setSubmitted(true);
      setReadyToSubmit(false);
    } catch {
      setError("The video could not be submitted. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  if (query.isPending) return <main className="mx-auto max-w-3xl space-y-4 p-6"><Button variant="ghost" className="-ml-3" asChild><Link to={backPath}><ArrowLeft className="mr-2 size-4" />{backLabel}</Link></Button><Card><CardContent className="flex items-center justify-center gap-2 py-16 text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" />Loading invitation…</CardContent></Card></main>;
  if (query.isError || !data) return <main className="mx-auto max-w-3xl space-y-4 p-6"><Button variant="ghost" className="-ml-3" asChild><Link to={backPath}><ArrowLeft className="mr-2 size-4" />{backLabel}</Link></Button><Card><CardContent className="py-12 text-center"><CircleAlert className="mx-auto mb-3 size-8" /><h1 className="text-xl font-semibold">Invitation unavailable</h1><p className="mt-2 text-sm text-muted-foreground">This link is invalid, expired, or has already been submitted.</p></CardContent></Card></main>;

  const completed = submitted || data.status === "SUBMITTED";
  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-8">
      {recording || uploading
        ? <Button variant="ghost" className="-ml-3" disabled><ArrowLeft className="mr-2 size-4" />{backLabel}</Button>
        : <Button variant="ghost" className="-ml-3" asChild><Link to={backPath}><ArrowLeft className="mr-2 size-4" />{backLabel}</Link></Button>}
      <header className="space-y-2"><Badge variant="outline" className="border-slate-300 dark:border-slate-700">RECORDED MOCK INTERVIEW</Badge><h1 className="text-3xl font-semibold tracking-tight">{data.interviewTypeName}</h1><p className="text-muted-foreground">Hello {data.recipientName}. Your interviewer has prepared {data.questions.length} question(s).</p></header>
      <Card className="rounded-2xl"><CardHeader><CardTitle>Questions</CardTitle><CardDescription>Review the questions before recording your answers.</CardDescription></CardHeader><CardContent><ol className="list-decimal space-y-3 pl-5">{data.questions.map((question, index) => <li key={`${index}-${question}`} className="pl-1 leading-6">{question}</li>)}</ol></CardContent></Card>
      {completed ? <>
        <Card className="rounded-2xl"><CardContent className="flex items-center gap-3 py-8"><CheckCircle2 className="size-6" /><div><h2 className="font-semibold">Interview submitted</h2><p className="text-sm text-muted-foreground">{data.videoAvailable ? "Your recording was received and is available to reviewers for 30 days." : "Your submission is on record, but its video is no longer available."} Check this page again after your reviewer publishes feedback.</p></div></CardContent></Card>
        {data.feedbackPublishedAt && <Card className="rounded-2xl"><CardHeader><CardTitle>Published feedback</CardTitle><CardDescription>Your reviewer shared this feedback on {new Date(data.feedbackPublishedAt).toLocaleString()}.</CardDescription></CardHeader><CardContent className="space-y-4">
          {data.recommendation && <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Recommendation</p><p className="mt-1 font-medium">{data.recommendation}</p></div>}
          {data.overallFeedback && <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Overall feedback</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{data.overallFeedback}</p></div>}
          {data.scores.map((score) => <article key={score.competencyName} className="rounded-lg border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{score.competencyName}</h3><Badge variant="outline" className="border-slate-300 dark:border-slate-700">{score.score ?? "—"} / {score.maxScore}</Badge></div>{score.feedback && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{score.feedback}</p>}</article>)}
        </CardContent></Card>}
        <Button asChild><Link to={backPath}>{internalId != null ? "Return to my interviews" : "Finish"}</Link></Button>
      </> : (
        <Card className="rounded-2xl"><CardHeader><CardTitle className="flex items-center gap-2"><Video className="size-5" />Record your answers</CardTitle><CardDescription>Your video is private and will be available to authorized interview reviewers for 30 days after submission.</CardDescription></CardHeader><CardContent className="space-y-4">
          {!recording && !readyToSubmit && <label className="flex items-start gap-3 rounded-xl border p-4 text-sm"><input className="mt-1" type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} /><span>I agree to enable my camera and microphone and record my answers. I understand the submitted video is stored for up to 30 days and can be viewed by authorized interview reviewers.</span></label>}
          {recording && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><span className="size-2 animate-pulse rounded-full bg-slate-900 dark:bg-slate-100" />Recording · {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</div>}
          {stream && <video ref={videoRef} className="max-h-[60vh] w-full rounded-xl bg-black" autoPlay muted playsInline />}
          {previewUrl && readyToSubmit && <video className="max-h-[60vh] w-full rounded-xl bg-black" controls src={previewUrl} />}
          <div className="flex flex-wrap gap-3">
            {!recording && !readyToSubmit && <Button disabled={!accepted} onClick={() => void startRecording()}><Camera className="mr-2 size-4" /><Mic className="mr-2 size-4" />Enable camera and start</Button>}
            {recording && <Button variant="outline" onClick={stopRecording}><Square className="mr-2 size-4" />Stop recording</Button>}
            {readyToSubmit && <><Button onClick={() => void submitRecording()} disabled={uploading}><CheckCircle2 className="mr-2 size-4" />{uploading ? "Submitting…" : "Submit interview"}</Button><Button variant="outline" onClick={() => { setReadyToSubmit(false); setPreviewUrl(""); }}>Record again</Button></>}
            {uploading && !readyToSubmit && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Uploading recorded video…</p>}
          </div>
          {error && <p role="alert" className="rounded-lg border p-3 text-sm">{error}</p>}
        </CardContent></Card>
      )}
      <p className="text-center text-xs text-muted-foreground">You can close this page after submission. Contact your interviewer if you need a new invitation link.</p>
    </main>
  );
}
