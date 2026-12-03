import {
  mockInterviewApi,
  type RecordedInterviewPublic,
  type RecordedInterviewTranscriptPreview,
} from "@/api/features/mock-interviews.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLiveSpeechRecognition } from "@/hooks/useLiveSpeechRecognition";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Camera, Check, CheckCircle2, CircleAlert, LoaderCircle, Mic, Play, Square, Video } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

const MIN_AUDIO_ACTIVITY_MS = 1500;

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
  const [recordingConsent, setRecordingConsent] = useState(false);
  const [aiProcessingConsent, setAiProcessingConsent] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [recording, setRecording] = useState(false);
  const [pausedForFocus, setPausedForFocus] = useState(false);
  const [focusWarning, setFocusWarning] = useState("");
  const [focusViolationCount, setFocusViolationCount] = useState(0);
  const [audioActivityMs, setAudioActivityMs] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [readyToSubmit, setReadyToSubmit] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [transcriptPreview, setTranscriptPreview] = useState<RecordedInterviewTranscriptPreview | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const [transcriptError, setTranscriptError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const liveSpeech = useLiveSpeechRecognition(aiProcessingConsent);
  const pauseLiveSpeech = liveSpeech.pause;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const uploadQueueRef = useRef<Promise<void>>(Promise.resolve());
  const uploadErrorRef = useRef(false);
  const nextChunkRef = useRef(0);
  const previewChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioMonitorRef = useRef<number | null>(null);
  const audioActivityRef = useRef(0);
  const focusViolationCountRef = useRef(0);
  const focusPauseRef = useRef(false);
  const transcriptRequestIdRef = useRef(0);
  const data = query.data as RecordedInterviewPublic | undefined;
  const backPath = internalId != null ? "/mock-interviews" : "/";
  const backLabel = internalId != null ? "Back to my interviews" : "Back to home";

  async function generateTranscriptPreview() {
    if (!aiProcessingConsent) return;
    const requestId = ++transcriptRequestIdRef.current;
    setTranscribing(true);
    setTranscriptError("");
    setTranscriptPreview(null);
    try {
      const result = internalId != null
        ? await mockInterviewApi.previewMyRecordedInterviewTranscript(internalId)
        : await mockInterviewApi.previewRecordedInterviewTranscript(token);
      if (requestId === transcriptRequestIdRef.current) setTranscriptPreview(result);
    } catch {
      if (requestId === transcriptRequestIdRef.current) {
        setTranscriptError("Could not create the transcript preview. Retry it, or review the video and record again.");
      }
    } finally {
      if (requestId === transcriptRequestIdRef.current) setTranscribing(false);
    }
  }

  const reportError = useCallback((message: string) => {
    setError(message);
    toast.error("Recording needs attention", { description: message });
  }, []);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    if (!recording || pausedForFocus) return;
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording, pausedForFocus]);

  const closeAudioMonitor = useCallback(() => {
    if (audioMonitorRef.current != null) {
      window.clearInterval(audioMonitorRef.current);
      audioMonitorRef.current = null;
    }
    void audioContextRef.current?.close();
    audioContextRef.current = null;
  }, []);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    closeAudioMonitor();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [closeAudioMonitor, previewUrl]);

  useEffect(() => {
    if (!recording) return;
    const pauseForFocusLoss = () => {
      if (!document.hidden && document.fullscreenElement) return;
      if (recorderRef.current?.state !== "recording") return;
      recorderRef.current.pause();
      pauseLiveSpeech();
      setPausedForFocus(true);
      setFocusWarning("Recording paused because this interview screen lost focus. Return to this page and resume in full screen.");
      if (!focusPauseRef.current) {
        focusPauseRef.current = true;
        focusViolationCountRef.current += 1;
        setFocusViolationCount(focusViolationCountRef.current);
      }
    };
    document.addEventListener("visibilitychange", pauseForFocusLoss);
    document.addEventListener("fullscreenchange", pauseForFocusLoss);
    return () => {
      document.removeEventListener("visibilitychange", pauseForFocusLoss);
      document.removeEventListener("fullscreenchange", pauseForFocusLoss);
    };
  }, [pauseLiveSpeech, recording]);

  async function startRecording() {
    setError("");
    setFocusWarning("");
    setPausedForFocus(false);
    focusPauseRef.current = false;
    focusViolationCountRef.current = 0;
    setFocusViolationCount(0);
    audioActivityRef.current = 0;
    setAudioActivityMs(0);
    setReadyToSubmit(false);
    transcriptRequestIdRef.current += 1;
    setTranscriptPreview(null);
    liveSpeech.reset();
    setTranscribing(false);
    setTranscriptError("");
    setElapsed(0);
    previewChunksRef.current = [];
    nextChunkRef.current = 0;
    uploadErrorRef.current = false;
    uploadQueueRef.current = Promise.resolve();
    let camera: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser cannot access the camera and microphone. Use a current browser over HTTPS.");
      }
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        try {
          await document.documentElement.requestFullscreen();
        } catch {
          setFocusWarning("Full screen was not enabled. The page will still pause recording if you switch tabs.");
        }
      }
      camera = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (camera.getAudioTracks().length === 0 || !camera.getAudioTracks()[0].enabled) {
        throw new Error("A working microphone is required. Enable your microphone and try again.");
      }
      if (internalId != null) {
        await mockInterviewApi.consentToMyRecordedInterview(internalId, aiProcessingConsent);
      } else {
        await mockInterviewApi.consentToRecordedInterview(token, aiProcessingConsent);
      }

      streamRef.current = camera;
      setStream(camera);
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      audioContext.createMediaStreamSource(camera).connect(analyser);
      const audioSamples = new Uint8Array(analyser.fftSize);
      audioMonitorRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(audioSamples);
        const rms = Math.sqrt(audioSamples.reduce((sum, sample) => {
          const value = (sample - 128) / 128;
          return sum + value * value;
        }, 0) / audioSamples.length);
        if (rms > 0.025) audioActivityRef.current += 250;
        setAudioActivityMs(audioActivityRef.current);
      }, 250);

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
        liveSpeech.stop();
        camera?.getTracks().forEach((track) => track.stop());
        closeAudioMonitor();
        streamRef.current = null;
        setStream(null);
        setRecording(false);
        setPausedForFocus(false);
        focusPauseRef.current = false;
        setUploading(true);
        await uploadQueueRef.current;
        setUploading(false);
        const localPreview = new Blob(previewChunksRef.current, { type: "video/webm" });
        setPreviewUrl(URL.createObjectURL(localPreview));
        if (uploadErrorRef.current) {
          reportError("One or more video segments could not be uploaded. Record again after checking your connection.");
        } else if (audioActivityRef.current < MIN_AUDIO_ACTIVITY_MS) {
          reportError("No clear microphone audio was detected. Check that your microphone is on and speak while recording, then try again.");
        } else if (nextChunkRef.current > 0) {
          setReadyToSubmit(true);
          if (aiProcessingConsent) void generateTranscriptPreview();
          toast.success("Recording ready", { description: aiProcessingConsent
            ? "Your transcript preview is being prepared. Review it and your video before submitting."
            : "Review your video before submitting it to the interviewer." });
        } else {
          reportError("No video was recorded. Please try again.");
        }
      };
      recorder.start(5000);
      setRecording(true);
      if (aiProcessingConsent) liveSpeech.start();
    } catch (cause) {
      camera?.getTracks().forEach((track) => track.stop());
      closeAudioMonitor();
      setStream(null);
      const name = (cause as { name?: string })?.name;
      reportError(name === "NotAllowedError" || name === "PermissionDeniedError"
        ? "Camera and microphone access is required. Allow both permissions and try again."
        : cause instanceof Error
          ? cause.message
          : "Could not start recording. Check your camera, microphone, and network, then try again.");
    }
  }

  async function resumeAfterFocus() {
    setError("");
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      if (recorderRef.current?.state !== "paused") {
        reportError("The recording is not paused. Stop and restart it if the camera is unavailable.");
        return;
      }
      recorderRef.current.resume();
      liveSpeech.resume();
      focusPauseRef.current = false;
      setPausedForFocus(false);
      setFocusWarning("");
    } catch {
      reportError("Could not resume in full screen. Allow full-screen mode in your browser and try again.");
    }
  }

  async function submitRecording() {
    setError("");
    setUploading(true);
    try {
      if (internalId != null) {
        await mockInterviewApi.submitMyRecordedInterview(internalId, focusViolationCountRef.current);
      } else {
        await mockInterviewApi.submitRecordedInterview(token, focusViolationCountRef.current);
      }
      setSubmitted(true);
      setReadyToSubmit(false);
      toast.success("Interview submitted", { description: "Your answers are saved. You can return here to review published feedback." });
    } catch (cause) {
      reportError(cause instanceof Error
        ? cause.message
        : "The video could not be submitted. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
  }

  if (query.isPending) return <main className="mx-auto max-w-3xl space-y-4 p-6"><Button variant="ghost" className="-ml-3" asChild><Link to={backPath}><ArrowLeft className="mr-2 size-4" />{backLabel}</Link></Button><Card><CardContent className="flex items-center justify-center gap-2 py-16 text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" />Loading invitation…</CardContent></Card></main>;
  if (query.isError || !data) return <main className="mx-auto max-w-3xl space-y-4 p-6"><Button variant="ghost" className="-ml-3" asChild><Link to={backPath}><ArrowLeft className="mr-2 size-4" />{backLabel}</Link></Button><Card className="rounded-2xl"><CardContent className="py-12 text-center"><span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl border bg-slate-100 dark:border-slate-700 dark:bg-slate-900"><CircleAlert className="size-6" /></span><h1 className="text-xl font-semibold">Invitation unavailable</h1><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">This invitation may have been cancelled, expired, or already submitted. Return to your interview list or contact the interviewer if you think this is a mistake.</p><Button asChild variant="outline" className="mt-5 transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none"><Link to={backPath}>Return to interviews</Link></Button></CardContent></Card></main>;

  const completed = submitted || data.status === "SUBMITTED";
  const responseStep = completed || readyToSubmit ? 3 : recording || uploading ? 2 : 1;
  return (
    <main className="mx-auto w-full max-w-4xl space-y-6 p-4 animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none sm:p-8">
      {recording || uploading
        ? <Button variant="ghost" className="-ml-3" disabled><ArrowLeft className="mr-2 size-4" />{backLabel}</Button>
        : <Button variant="ghost" className="-ml-3 transition-transform duration-200 hover:-translate-x-0.5 motion-reduce:transition-none" asChild><Link to={backPath}><ArrowLeft className="mr-2 size-4" />{backLabel}</Link></Button>}
      <header className="relative isolate overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-800 via-slate-950 to-black px-5 py-6 text-white shadow-sm sm:px-7 sm:py-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-20 size-56 rounded-full border border-white/10" />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-200">RECORDED MOCK INTERVIEW</Badge>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{data.interviewTypeName}</h1>
              <p className="mt-2 text-sm text-slate-300">Hello {data.recipientName}. Take your time and answer each question clearly.</p>
            </div>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm">
            <p className="font-semibold tabular-nums">{data.questions.length} questions</p>
            <p className="mt-1 text-xs text-slate-300">Video retained for up to 30 days</p>
          </div>
        </div>
      </header>
      <ol aria-label="Interview response progress" className="grid gap-2 sm:grid-cols-3">
        {["Consent", "Record answers", "Review and submit"].map((label, index) => {
          const number = index + 1;
          const current = responseStep === number;
          const completeStep = responseStep > number;
          return (
            <li key={label} aria-current={current ? "step" : undefined} className={`flex items-center gap-3 rounded-xl border p-3 text-sm transition-all duration-200 motion-reduce:transition-none ${current ? "border-slate-900 bg-slate-50 font-medium text-slate-950 shadow-sm dark:border-slate-100 dark:bg-slate-900 dark:text-slate-50" : completeStep ? "border-slate-300 bg-slate-50/70 text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200" : "text-muted-foreground"}`}>
              <span className={`grid size-8 shrink-0 place-items-center rounded-full border text-xs font-semibold ${current ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900" : "border-slate-300 dark:border-slate-700"}`}>
                {completeStep ? <Check className="size-4" aria-hidden="true" /> : number}
              </span>
              {label}
            </li>
          );
        })}
      </ol>
      <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
        <CardHeader><CardTitle>Interview questions</CardTitle><CardDescription>Answer each question in order while looking toward the camera.</CardDescription></CardHeader>
        <CardContent>
          <ol className="space-y-3">
            {data.questions.map((question, index) => (
              <li key={`${index}-${question}`} className="flex items-start gap-3 rounded-xl border p-4 transition-all duration-150 hover:border-slate-400 hover:shadow-sm motion-reduce:transition-none dark:hover:border-slate-600">
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-slate-300 bg-slate-100 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="pt-1 leading-6">{question}</p>
                  {transcriptPreview && (() => {
                    const transcript = transcriptPreview.transcripts.find((item) => item.questionNumber === index + 1);
                    return (
                      <div className="mt-3 space-y-1 rounded-lg border bg-slate-50 p-3 text-sm dark:bg-slate-900">
                        <p className="text-xs font-medium text-muted-foreground">Speech-to-text preview</p>
                        <p className="whitespace-pre-wrap leading-6">{transcript?.answer || "No answer could be transcribed."}</p>
                        {!transcript?.speechDetected && transcript?.reviewNote && (
                          <p className="text-xs text-muted-foreground">{transcript.reviewNote}</p>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
      {transcribing && <p role="status" className="flex items-center gap-2 rounded-xl border bg-slate-50 p-3 text-sm dark:bg-slate-900"><LoaderCircle className="size-4 animate-spin" />AI is transcribing your answers. This may take a moment.</p>}
      {transcriptError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 text-sm"><p>{transcriptError}</p><Button type="button" size="sm" variant="outline" onClick={() => void generateTranscriptPreview()}>Retry transcript</Button></div>}
      {readyToSubmit && !aiProcessingConsent && <p className="rounded-xl border bg-slate-50 p-3 text-sm text-muted-foreground dark:bg-slate-900">AI transcript preview was not enabled for this recording. You can still review the video or record again before submitting.</p>}
      {completed ? <>
        <Card className="rounded-2xl border-slate-300 bg-slate-50/70 shadow-sm animate-in fade-in zoom-in-95 duration-200 dark:border-slate-700 dark:bg-slate-900/50 motion-reduce:animate-none"><CardContent className="flex items-start gap-4 py-7"><span className="grid size-11 shrink-0 place-items-center rounded-xl border bg-background"><CheckCircle2 className="size-5" /></span><div><h2 className="font-semibold">Interview submitted</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{data.videoAvailable ? "Your recording is available to authorized reviewers for 30 days." : "Your submission is on record, but its video is no longer available."} {data.aiProcessingConsentGiven ? "AI processing was requested; the reviewer will see the transcript and suggestions when ready. The transcript is retained with the interview record after the video expires." : "You did not opt in to AI processing; a reviewer can score your recording manually while it is available."} Check back after feedback is published.</p></div></CardContent></Card>
        {data.feedbackPublishedAt && <Card className="rounded-2xl animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none"><CardHeader><CardTitle>Published feedback</CardTitle><CardDescription>Your reviewer shared this feedback on {new Date(data.feedbackPublishedAt).toLocaleString()}.</CardDescription></CardHeader><CardContent className="space-y-4">
          {data.recommendation && <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Recommendation</p><p className="mt-1 font-medium">{data.recommendation}</p></div>}
          {data.overallFeedback && <div className="rounded-lg border p-4"><p className="text-xs text-muted-foreground">Overall feedback</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{data.overallFeedback}</p></div>}
          {data.scores.map((score) => <article key={score.competencyName} className="rounded-lg border p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{score.competencyName}</h3><Badge variant="outline" className="border-slate-300 dark:border-slate-700">{score.score ?? "—"} / {score.maxScore}</Badge></div>{score.feedback && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{score.feedback}</p>}</article>)}
        </CardContent></Card>}
        <Button asChild className="transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none"><Link to={backPath}>{internalId != null ? "Return to my interviews" : "Finish"}</Link></Button>
      </> : (
        <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Video className="size-5" />Record your answers</CardTitle>
            <CardDescription>
              The video is kept for up to 30 days. With your consent, live speech recognition shows a temporary transcript while you speak, then Google Gemini creates a question-by-question transcript preview after recording. Review the final text and re-record if needed; no scores are shown in the preview.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!recording && !readyToSubmit && (
              <div className="space-y-3 animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none">
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-sm transition-colors hover:bg-slate-50/70 focus-within:ring-2 focus-within:ring-ring dark:hover:bg-slate-900/50 motion-reduce:transition-none">
                  <input
                    className="mt-1 size-4 shrink-0 accent-slate-900 dark:accent-slate-100"
                    type="checkbox"
                    checked={recordingConsent}
                    onChange={(event) => setRecordingConsent(event.target.checked)}
                  />
                  <span className="leading-6">
                    <span className="font-semibold">Required: recording consent.</span> I agree to record my answers using my camera and microphone. My recording will be available to authorized interview reviewers for up to 30 days.
                  </span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border p-4 text-sm transition-colors hover:bg-slate-50/70 focus-within:ring-2 focus-within:ring-ring dark:hover:bg-slate-900/50 motion-reduce:transition-none">
                  <input
                    className="mt-1 size-4 shrink-0 accent-slate-900 dark:accent-slate-100"
                    type="checkbox"
                    checked={aiProcessingConsent}
                    onChange={(event) => setAiProcessingConsent(event.target.checked)}
                  />
                  <span className="leading-6">
                    <span className="font-semibold">Optional: AI transcription preview.</span> If selected, your browser's speech-recognition service may process audio to show temporary text while recording, and Google Gemini will transcribe your answers after recording so you can review or re-record. After submission, reviewers may also receive private AI scoring suggestions; no scores are shown in your preview. The transcript may remain with the interview record after the video expires.
                  </span>
                </label>
                {!recordingConsent && <p className="flex items-center gap-2 rounded-xl border bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <CircleAlert className="size-4 shrink-0" />Agree to recording consent to enable the camera and microphone.
                </p>}
              </div>
            )}
            {recording && (
              <div className="space-y-3 rounded-2xl border bg-slate-50/70 p-4 dark:bg-slate-900/50">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`size-2.5 rounded-full ${pausedForFocus ? "bg-slate-400" : "animate-pulse bg-slate-900 dark:bg-slate-100"}`} />
                  <span className="text-sm font-semibold">{pausedForFocus ? "Recording paused" : "Recording in progress"}</span>
                  <Badge variant="outline" className="rounded-full border-slate-300 tabular-nums dark:border-slate-700">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</Badge>
                  <span className="ml-auto text-xs text-muted-foreground">Screen interruptions: {focusViolationCount}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800" role="progressbar" aria-label="Microphone activity detected" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(audioActivityMs / 80))}>
                  <div className="h-full bg-slate-800 transition-all duration-300 dark:bg-slate-200 motion-reduce:transition-none" style={{ width: `${Math.min(100, audioActivityMs / 80)}%` }} />
                </div>
                <p className="text-xs text-muted-foreground">
                  Microphone activity detected for {Math.floor(audioActivityMs / 1000)} seconds. Speak clearly for every answer; the interview cannot be submitted without audio.
                </p>
              </div>
            )}
            {recording && aiProcessingConsent && (
              <section aria-label="Live speech-to-text" className="space-y-2 rounded-2xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Live transcript (temporary)</h3>
                  <Badge variant="outline" className="rounded-full border-slate-300 text-xs dark:border-slate-700">
                    {liveSpeech.status === "listening" ? "Listening" : liveSpeech.status === "paused" ? "Paused" : liveSpeech.status === "unsupported" ? "Unavailable" : liveSpeech.status === "error" ? "Stopped" : "Starting"}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">Using your browser language ({liveSpeech.language}). This draft may differ from the final transcript.</p>
                {liveSpeech.status === "unsupported" ? (
                  <p role="status" className="text-sm text-muted-foreground">Live speech recognition is not supported in this browser. You can still review the full AI transcript after recording.</p>
                ) : liveSpeech.status === "error" ? (
                  <p role="status" className="text-sm text-muted-foreground">Live transcription stopped, but your recording continues. The full AI transcript can still be prepared after recording.</p>
                ) : (
                  <p aria-live="polite" className="min-h-12 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-6 dark:bg-slate-900">
                    {liveSpeech.transcript}
                    {liveSpeech.interimTranscript && <span className="text-muted-foreground"> {liveSpeech.interimTranscript}</span>}
                    {!liveSpeech.transcript && !liveSpeech.interimTranscript && (
                      <span className="text-muted-foreground">{liveSpeech.status === "paused" ? "Transcript pauses while recording is paused." : "Recognized speech will appear here as you speak."}</span>
                    )}
                  </p>
                )}
              </section>
            )}
            {focusWarning && <p role="alert" className="flex items-start gap-2 rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-900"><CircleAlert className="mt-0.5 size-4 shrink-0" />{focusWarning}</p>}
            {stream && <video ref={videoRef} className="aspect-video max-h-[60vh] w-full rounded-2xl border bg-black object-contain shadow-sm" autoPlay muted playsInline aria-label="Live camera preview" />}
            {previewUrl && readyToSubmit && <video className="aspect-video max-h-[60vh] w-full rounded-2xl border bg-black object-contain shadow-sm animate-in fade-in duration-200 motion-reduce:animate-none" controls src={previewUrl} aria-label="Recorded interview preview" />}
            <div className="flex flex-wrap items-center gap-3 border-t pt-4">
              {!recording && !readyToSubmit && <Button className="rounded-xl transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none" disabled={!recordingConsent} onClick={() => void startRecording()}><Camera className="mr-2 size-4" /><Mic className="mr-2 size-4" />Enable camera and start</Button>}
              {recording && pausedForFocus && <Button className="rounded-xl transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none" onClick={() => void resumeAfterFocus()}><Play className="mr-2 size-4" />Return and resume</Button>}
              {recording && <Button variant="outline" className="rounded-xl transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none" onClick={stopRecording}><Square className="mr-2 size-4" />Stop recording</Button>}
              {readyToSubmit && <><Button className="rounded-xl transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none" onClick={() => void submitRecording()} disabled={uploading || transcribing}><CheckCircle2 className="mr-2 size-4" />{uploading ? "Submitting…" : transcribing ? "Transcribing answers…" : "Submit interview"}</Button><Button variant="outline" className="rounded-xl transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none" disabled={transcribing} onClick={() => { transcriptRequestIdRef.current += 1; setTranscriptPreview(null); setTranscriptError(""); setReadyToSubmit(false); setPreviewUrl(""); }}>Record again</Button></>}
              {uploading && !readyToSubmit && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Uploading video segments. Keep this page open…</p>}
            </div>
            {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 animate-in fade-in slide-in-from-top-1 duration-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 motion-reduce:animate-none">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              <p>{error}</p>
            </div>}
          </CardContent>
        </Card>
      )}
      {!completed && <p className="text-center text-xs text-muted-foreground">
        Switching tabs or leaving full screen pauses the recording and is counted for the reviewer. Browsers cannot prevent other apps or windows from opening.
      </p>}
    </main>
  );
}
