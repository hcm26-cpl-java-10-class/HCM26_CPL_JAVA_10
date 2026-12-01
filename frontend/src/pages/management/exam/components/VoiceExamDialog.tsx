import { examApi } from "@/api";
import { aiQuestionGeneratorApi } from "@/api/features/ai-question-generator.api";
import { Badge } from "@/components/ui/badge";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { VoiceSuggestResponse } from "@/types/features/ai-question-generator";
import type { ExamType, QuestionDifficulty, QuestionType } from "@/types/features/exam";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mic, Sparkles, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ExamConfigFields } from "../ExamConfigFields";
import { buildExamRequest, DEFAULT_CONFIG, getRequiredFieldErrors, validateConfig, type ExamConfigForm } from "../examConfig";

const MAX_RECORD_SECONDS = 60;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;

// Same defaults as the manual Create Exam form (60 minutes, no category or question format pre-filled).
const initialConfig = (): ExamConfigForm => ({ ...DEFAULT_CONFIG });
const DEFAULT_DURATION = "60";

const TYPE_LABEL: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: "Multiple Choice",
  ESSAY: "Essay",
  CODING: "Coding",
};

const ALLOWED: Record<ExamType, QuestionType[]> = {
  MULTIPLE_CHOICE: ["MULTIPLE_CHOICE"],
  ESSAY: ["ESSAY"],
  CODING: ["CODING"],
  MC_CODING: ["MULTIPLE_CHOICE", "CODING"],
  MIXED: ["MULTIPLE_CHOICE", "ESSAY", "CODING"],
};

type Step = "input" | "review";

type MicIssue = "insecure" | "denied" | "notFound" | "busy" | "unknown";

const MIC_MESSAGE: Record<MicIssue, string> = {
  insecure: "The microphone needs a secure page (HTTPS or localhost). Open the app at http://localhost:5173.",
  denied:
    "Microphone access is blocked for this site. Click the site icon in the address bar, set Microphone to Allow, then try again. You can also type your request.",
  notFound: "No microphone was found. Connect a microphone or type your request.",
  busy: "The microphone is in use by another app or could not be read. Close the other app and try again.",
  unknown: "Could not start the microphone. Type your request instead.",
};

const ALL_TYPES: QuestionType[] = ["MULTIPLE_CHOICE", "ESSAY", "CODING"];

/** One criteria row per question type. "ANY" = no difficulty filter when picking from the bank. */
interface PickRow {
  type: QuestionType;
  count: number;
  difficulty: QuestionDifficulty | "ANY";
}

// Always lists all three types; a type missing from the AI result gets count 0 (skipped).
function buildRequestRows(incoming: PickRow[]): PickRow[] {
  return ALL_TYPES.map((t) => incoming.find((r) => r.type === t) ?? { type: t, count: 0, difficulty: "ANY" });
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function errorMessage(error: unknown, fallback: string): string {
  const data = (error as { response?: { data?: { message?: string } } })?.response?.data;
  return data?.message || fallback;
}

/** Field errors from a validation response, keyed by ExamDTO field (the save request wraps it as "exam.<field>"). */
function serverFieldErrors(error: unknown): Record<string, string> {
  const data = (error as { response?: { data?: { errors?: Record<string, string[]> } } })?.response?.data;
  return Object.fromEntries(
    Object.entries(data?.errors ?? {})
      .filter(([, messages]) => messages.length > 0)
      .map(([key, messages]) => [key.replace(/^exam\./, ""), messages[0]]),
  );
}

function AiBadge({ source }: { source?: string }) {
  if (source === "AI") {
    return <Badge className="bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">AI suggested</Badge>;
  }
  return <Badge variant="outline">Needs input</Badge>;
}

export function VoiceExamDialog({ open, onOpenChange }: Props) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<Step>("input");
  const [transcript, setTranscript] = useState("");
  const [consent, setConsent] = useState(false);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [suggestion, setSuggestion] = useState<VoiceSuggestResponse | null>(null);
  const [micIssue, setMicIssue] = useState<MicIssue | null>(null);

  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState(DEFAULT_DURATION);
  const [cfg, setCfg] = useState<ExamConfigForm>(initialConfig);
  const [topic, setTopic] = useState("");
  const [requests, setRequests] = useState<PickRow[]>([]);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  // Types the exam type does not allow are locked at count 0.
  const allRows = buildRequestRows(requests);
  const allowedTypes: QuestionType[] = cfg.examType ? ALLOWED[cfg.examType] : ALL_TYPES;
  const isOutsideExamType = (t: QuestionType) => !allowedTypes.includes(t);
  const rows = allRows.map((r) => (isOutsideExamType(r.type) ? { ...r, count: 0 } : r));

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startingRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
  const idempotencyFingerprintRef = useRef<string | null>(null);

  const recordingSupported =
    typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

  const { data: courses = [] } = useQuery({
    queryKey: ["voice-exam-link-courses"],
    queryFn: () => examApi.getLinkCourses(),
    enabled: open,
  });

  const stopTracks = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const reset = () => {
    stopTracks();
    setStep("input");
    setTranscript("");
    setConsent(false);
    setAudioBlob(null);
    setRecording(false);
    setSeconds(0);
    setSuggestion(null);
    setTitle("");
    setDuration(DEFAULT_DURATION);
    setCfg(initialConfig());
    setTopic("");
    setRequests([]);
    setShowErrors(false);
    setServerErrors({});
    setMicIssue(null);
    idempotencyKeyRef.current = null;
  };

  useEffect(() => () => stopTracks(), []);

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const checkMicPermission = async (): Promise<string> => {
    try {
      const status = await navigator.permissions.query({ name: "microphone" as never });
      return status.state;
    } catch {
      // Some browsers do not support querying the microphone permission.
      return "unknown";
    }
  };

  const startRecording = async () => {
    // Ignore repeated clicks while permission/stream setup is still pending, or while already recording.
    if (startingRef.current || recorderRef.current?.state === "recording") return;
    startingRef.current = true;
    try {
      setMicIssue(null);
      if (!window.isSecureContext) {
        setMicIssue("insecure");
        return;
      }
      if ((await checkMicPermission()) === "denied") {
        setMicIssue("denied");
        return;
      }
      stopTracks();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        stopTracks();
        setRecording(false);
        if (blob.size > MAX_AUDIO_BYTES) {
          toast.error("Recording exceeds 5 MB. Please record a shorter request.");
          return;
        }
        setAudioBlob(blob);
      };
      recorder.start();
      setAudioBlob(null);
      setSeconds(0);
      setRecording(true);
      let elapsed = 0;
      timerRef.current = window.setInterval(() => {
        elapsed += 1;
        setSeconds(elapsed);
        if (elapsed >= MAX_RECORD_SECONDS) recorderRef.current?.stop();
      }, 1000);
    } catch (err) {
      stopTracks();
      const name = (err as DOMException)?.name;
      if (name === "NotAllowedError" || name === "SecurityError") setMicIssue("denied");
      else if (name === "NotFoundError" || name === "OverconstrainedError") setMicIssue("notFound");
      else if (name === "NotReadableError" || name === "AbortError") setMicIssue("busy");
      else setMicIssue("unknown");
    } finally {
      startingRef.current = false;
    }
  };

  const stopRecording = () => recorderRef.current?.stop();

  const transcribeMutation = useMutation({
    mutationFn: () => {
      if (!audioBlob) throw new Error("No recording available.");
      return aiQuestionGeneratorApi.voiceTranscribe(audioBlob);
    },
    onSuccess: (res) => {
      setTranscript(res.transcript);
      toast.success("Transcript ready. Check and correct it before analyzing.");
    },
    onError: (e) => toast.error(errorMessage(e, "Could not transcribe the recording. Try again or type your request.")),
  });

  const applySuggestion = (res: VoiceSuggestResponse) => {
    setSuggestion(res);
    setTranscript(res.transcript || transcript);
    setTitle(res.examSuggestion.title ?? "");
    setDuration(res.examSuggestion.durationMinutes ? String(res.examSuggestion.durationMinutes) : DEFAULT_DURATION);
    setTopic(res.generationSuggestion.topic ?? "");
    setRequests(
      buildRequestRows(
        (res.generationSuggestion.requests ?? []).map((r) => ({
          type: r.type,
          count: r.count,
          difficulty: r.difficulty ?? "ANY",
        })),
      ),
    );
    const mention = res.courseMention?.trim().toLowerCase();
    const match = mention ? courses.find((c) => c.title.toLowerCase().includes(mention)) : undefined;
    setCfg({
      ...initialConfig(),
      examType: res.examSuggestion.examType ?? "",
      category: res.examSuggestion.category ?? "",
      startTime: res.examSuggestion.startTime ?? "",
      endTime: res.examSuggestion.endTime ?? "",
      courseId: match ? String(match.id) : "",
      courseName: match?.title ?? "",
    });
    setShowErrors(false);
    idempotencyKeyRef.current = null;
    setStep("review");
  };

  const suggestMutation = useMutation({
    mutationFn: () => aiQuestionGeneratorApi.voiceSuggest(transcript.trim()),
    onSuccess: applySuggestion,
    onError: (e) => toast.error(errorMessage(e, "Could not analyze the request. Please try again.")),
  });

  const durationValue = Number(duration);
  const durationOk = Number.isInteger(durationValue) && durationValue >= 1 && durationValue <= 600;
  // Same required-field rules as the manual Create Exam form; questions are optional.
  const clientErrors: Record<string, string> = {
    ...(title.trim() ? {} : { title: "Title is required." }),
    ...(durationOk ? {} : { durationMinutes: "Duration must be a whole number from 1 to 600 minutes." }),
    ...getRequiredFieldErrors(cfg),
  };
  const activeRequests = rows.filter((r) => r.count >= 1);
  // Problems shown in red on the fields and as a toast; empty means the exam can be created.
  const findSaveProblems = (): string[] => {
    const fieldProblems = Object.values(clientErrors);
    if (fieldProblems.length > 0) return fieldProblems;
    const configProblem = validateConfig(durationValue, cfg);
    return configProblem ? [configProblem] : [];
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        exam: buildExamRequest(title, duration, cfg, true),
        picks: activeRequests.map((r) => ({
          type: r.type,
          count: r.count,
          difficulty: r.difficulty === "ANY" ? null : r.difficulty,
        })),
        topic: topic.trim() || null,
      };
      // Same payload retried after a network failure reuses the key; a changed payload gets a new one.
      const fingerprint = JSON.stringify(payload);
      if (!idempotencyKeyRef.current || idempotencyFingerprintRef.current !== fingerprint) {
        idempotencyKeyRef.current = crypto.randomUUID();
        idempotencyFingerprintRef.current = fingerprint;
      }
      return aiQuestionGeneratorApi.voiceSaveDraft(payload, idempotencyKeyRef.current);
    },
    onSuccess: () => {
      handleOpenChange(false);
      void queryClient.invalidateQueries({ queryKey: ["exam-management"] });
      toast.success("Exam created successfully");
    },
    onError: (e) => {
      const fields = serverFieldErrors(e);
      setServerErrors(fields);
      setShowErrors(true);
      toast.error(Object.values(fields)[0] ?? errorMessage(e, "Could not create the exam."));
    },
  });

  // Same flow as the manual form: the button is enabled once a title exists; other problems are highlighted on click.
  const handleCreate = () => {
    setServerErrors({});
    setShowErrors(true);
    const problems = findSaveProblems();
    if (problems.length > 0) {
      toast.error(problems[0]);
      return;
    }
    saveMutation.mutate();
  };

  const updateRequest = (index: number, patch: Partial<PickRow>) => {
    setRequests(allRows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const canAnalyze = transcript.trim().length > 0 && consent && !recording;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-5" /> Create with AI
          </DialogTitle>
          <DialogDescription>
            Describe the exam by voice or text. AI suggests the exam settings and which questions to take from the question bank.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
          {step === "input" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="voice-text">Request (text)</Label>
                <Textarea
                  id="voice-text"
                  rows={4}
                  maxLength={4000}
                  placeholder="e.g. Create a 45-minute Java quiz with 10 multiple choice and 2 essay questions"
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                />
              </div>

              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex flex-wrap items-end gap-3">
                  {recording ? (
                    <Button type="button" variant="outline" onClick={stopRecording}>
                      <Square className="mr-2 size-4" /> Stop ({seconds}s / {MAX_RECORD_SECONDS}s)
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" onClick={startRecording} disabled={!recordingSupported}>
                      <Mic className="mr-2 size-4" /> {audioBlob ? "Record again" : "Record voice"}
                    </Button>
                  )}
                  {audioBlob && !recording && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={transcribeMutation.isPending}
                      onClick={() => transcribeMutation.mutate()}
                    >
                      {transcribeMutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                      Transcribe recording
                    </Button>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {!recordingSupported
                    ? "Recording is not supported in this browser. Please type your request."
                    : audioBlob
                      ? `Recorded ${(audioBlob.size / 1024).toFixed(0)} KB. Transcribe it, then check the text before analyzing.`
                      : "Up to 60 seconds / 5 MB. Requires HTTPS or localhost. Speak Vietnamese, English, or both."}
                </p>
                {micIssue && (
                  <div role="alert" className="rounded-md border border-slate-900 p-2 text-sm dark:border-slate-100">
                    {MIC_MESSAGE[micIssue]}
                  </div>
                )}
              </div>

              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                <span>
                  I agree to send this audio/text to Google Gemini for analysis. The system does not store the audio
                  or the transcript.
                </span>
              </label>
            </div>
          )}

          {step === "review" && suggestion && (
            <div className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="voice-transcript">Transcript</Label>
                <Textarea
                  id="voice-transcript"
                  rows={3}
                  maxLength={4000}
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={suggestMutation.isPending || !transcript.trim()}
                  onClick={() => {
                    setAudioBlob(null);
                    suggestMutation.mutate();
                  }}
                >
                  {suggestMutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  Re-analyze (resets suggestions and questions)
                </Button>
                {suggestion.provider === "FALLBACK" && (
                  <p className="text-xs text-muted-foreground">
                    Gemini is not configured; only simple keywords (duration, question counts) were detected.
                  </p>
                )}
              </div>

              <ExamConfigFields
                title={title}
                setTitle={setTitle}
                duration={duration}
                setDuration={setDuration}
                cfg={cfg}
                setCfg={setCfg}
                showErrors={showErrors}
                errors={showErrors ? { ...clientErrors, ...serverErrors } : {}}
              />
              {suggestion.courseMention && (
                <p className="text-xs text-muted-foreground">Mentioned: “{suggestion.courseMention}”. Please confirm the course.</p>
              )}

              <div className="space-y-2">
                <Label htmlFor="voice-topic">Topic</Label>
                <Input id="voice-topic" value={topic} onChange={(e) => setTopic(e.target.value)} />
              </div>

              <div className="space-y-3 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium">Questions from the question bank</p>
                  <AiBadge source={activeRequests.length ? suggestion.fieldSources.requests : "MISSING"} />
                </div>
                <p className="text-xs text-muted-foreground">
                  AI never writes new questions. The exam takes random active questions from the bank that match these criteria.
                </p>
                {rows.map((r, i) => (
                  <div
                    key={r.type}
                    className={`grid grid-cols-2 items-end gap-3 md:grid-cols-3 ${isOutsideExamType(r.type) ? "opacity-50" : ""}`}
                  >
                    <div className="text-sm font-medium">
                      {TYPE_LABEL[r.type]}
                      {isOutsideExamType(r.type) ? (
                        <span className="ml-2 text-xs text-muted-foreground">(locked by exam type)</span>
                      ) : null}
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Count (0-20, 0 = skip)</Label>
                      <Input
                        type="number"
                        min={0}
                        max={20}
                        disabled={isOutsideExamType(r.type)}
                        value={r.count}
                        onChange={(e) => updateRequest(i, { count: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Difficulty</Label>
                      <Select
                        value={r.difficulty}
                        disabled={isOutsideExamType(r.type)}
                        onValueChange={(v) => updateRequest(i, { difficulty: v as PickRow["difficulty"] })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ANY">Any</SelectItem>
                          <SelectItem value="EASY">Easy</SelectItem>
                          <SelectItem value="MEDIUM">Medium</SelectItem>
                          <SelectItem value="HARD">Hard</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t pt-4">
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          {step === "input" ? (
            <Button type="button" disabled={!canAnalyze || suggestMutation.isPending} onClick={() => suggestMutation.mutate()}>
              {suggestMutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Analyze request
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => setStep("input")}>
                Back
              </Button>
              <Button type="button" disabled={saveMutation.isPending || !title.trim()} onClick={handleCreate}>
                {saveMutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Create Exam
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
