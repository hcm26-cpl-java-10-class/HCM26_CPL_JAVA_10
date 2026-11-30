import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Camera,
    CameraOff,
    CheckCircle2,
    Clock,
    Eye,
    EyeOff,
    Mic,
    MicOff,
    Plus,
    Radio,
    Send,
    Trash2,
    UserRound,
    Video,
} from "lucide-react";
import { toast } from "sonner";

import {
    examApi,
    examInterviewApi,
    type InterviewAttemptSummaryDTO,
    type InterviewQuestionDTO,
    type InterviewQuestionStatus,
} from "@/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useExamInterviewRtc, type InterviewRtcStatus } from "@/hooks/useExamInterviewRtc";
import type { InterviewSignalingMessage } from "@/lib/exam-interview-rtc";
import { getErrorMessage } from "../examConfig";

const STATUS_BADGE: Record<InterviewQuestionStatus, { label: string; className: string }> = {
    PENDING: { label: "Pending", className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" },
    ASKING: { label: "Asking", className: "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900" },
    COMPLETED: { label: "Completed", className: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200" },
    SKIPPED: { label: "Skipped", className: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400" },
};

const RTC_STATUS_LABEL: Record<InterviewRtcStatus, string> = {
    off: "Disconnected",
    connecting: "Connecting...",
    waiting: "Waiting for candidate",
    live: "Live",
    error: "Connection denied",
};

// Stable references: `data ?? []` creates a new array every render, which made the
// effects below set state on every render (infinite render loop).
const EMPTY_ATTEMPTS: InterviewAttemptSummaryDTO[] = [];
const EMPTY_QUESTIONS: InterviewQuestionDTO[] = [];

function toStudentPayload(q: InterviewQuestionDTO) {
    return {
        id: q.id,
        examId: q.examId,
        attemptId: q.attemptId,
        questionText: q.questionText,
        questionType: q.questionType,
        topic: q.topic,
        askedOrder: q.askedOrder,
        status: q.status,
        createdAt: q.createdAt,
    };
}

function formatElapsed(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ExamInterviewPanel({ examId }: { examId: number }) {
    const queryClient = useQueryClient();

    const [selectedAttemptId, setSelectedAttemptId] = useState<number | null>(null);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [displayedQuestionId, setDisplayedQuestionId] = useState<number | null>(null);

    const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
    const localVideoRef = useRef<HTMLVideoElement | null>(null);

    // The question currently shown on the candidate's screen (re-sent when the candidate (re)joins).
    const displayedQuestionRef = useRef<ReturnType<typeof toStudentPayload> | null>(null);
    const sendEventRef = useRef<(type: string, payload?: unknown) => void>(() => undefined);

    const handleRtcEvent = useCallback((message: InterviewSignalingMessage) => {
        if (message.type === "peer-joined") {
            const current = displayedQuestionRef.current;
            if (current) {
                sendEventRef.current("interview-question", current);
            } else {
                sendEventRef.current("interview-question-clear");
            }
        }
    }, []);

    const rtc = useExamInterviewRtc({
        attemptId: selectedAttemptId,
        role: "INTERVIEWER",
        enabled: Boolean(selectedAttemptId),
        initialCamEnabled: false,
        initialMicEnabled: true,
        onEvent: handleRtcEvent,
    });
    sendEventRef.current = rtc.sendEvent;

    useEffect(() => {
        if (rtc.mediaError) {
            toast.warning(rtc.mediaError);
        }
    }, [rtc.mediaError]);

    const [customQuestionText, setCustomQuestionText] = useState("");
    const [customQuestionType, setCustomQuestionType] = useState("ORAL");
    const [customMaxScore, setCustomMaxScore] = useState("10");
    const [selectedBankQuestionId, setSelectedBankQuestionId] = useState<string>("");

    const [draftScores, setDraftScores] = useState<Record<number, string>>({});
    const [draftNotes, setDraftNotes] = useState<Record<number, string>>({});

    const attemptsQuery = useQuery({
        queryKey: ["exam-interview-attempts", examId],
        queryFn: () => examInterviewApi.listAttempts(examId),
        enabled: Number.isFinite(examId) && examId > 0,
    });

    const examDetailQuery = useQuery({
        queryKey: ["exam-detail", examId],
        queryFn: () => examApi.getById(String(examId)),
        enabled: Number.isFinite(examId) && examId > 0,
    });

    const attempts: InterviewAttemptSummaryDTO[] = attemptsQuery.data ?? EMPTY_ATTEMPTS;

    useEffect(() => {
        if (!selectedAttemptId && attempts.length > 0) {
            setSelectedAttemptId(attempts[0].attemptId);
        }
    }, [attempts, selectedAttemptId]);

    const selectedAttempt = useMemo(
        () => attempts.find((a) => a.attemptId === selectedAttemptId) ?? null,
        [attempts, selectedAttemptId],
    );

    const questionsQuery = useQuery({
        queryKey: ["exam-interview-questions", examId, selectedAttemptId],
        queryFn: () => examInterviewApi.listQuestions(examId, selectedAttemptId!),
        enabled: Boolean(selectedAttemptId),
    });

    const interviewQuestions: InterviewQuestionDTO[] = questionsQuery.data ?? EMPTY_QUESTIONS;

    useEffect(() => {
        const nextScores: Record<number, string> = {};
        const nextNotes: Record<number, string> = {};
        for (const q of interviewQuestions) {
            nextScores[q.id] = q.score != null ? String(q.score) : "";
            nextNotes[q.id] = q.interviewerNote ?? "";
        }
        setDraftScores(nextScores);
        setDraftNotes(nextNotes);
    }, [interviewQuestions]);

    // Attach remote & local WebRTC streams to video elements.
    useEffect(() => {
        const el = remoteVideoRef.current;
        if (!el) return;
        el.srcObject = rtc.remoteStream;
        if (rtc.remoteStream) void el.play().catch(() => undefined);
    }, [rtc.remoteStream]);

    // The local <video> is unmounted while the camera is off, so re-bind when it is toggled back on.
    useEffect(() => {
        const el = localVideoRef.current;
        if (!el) return;
        el.srcObject = rtc.localStream;
        if (rtc.localStream) void el.play().catch(() => undefined);
    }, [rtc.localStream, rtc.camEnabled]);

    useEffect(() => {
        setDisplayedQuestionId(null);
        displayedQuestionRef.current = null;
    }, [selectedAttemptId]);

    useEffect(() => {
        if (!selectedAttemptId) {
            setElapsedSeconds(0);
            return;
        }
        setElapsedSeconds(0);
        const timer = window.setInterval(() => {
            setElapsedSeconds((prev) => prev + 1);
        }, 1000);
        return () => window.clearInterval(timer);
    }, [selectedAttemptId]);

    const addQuestionMutation = useMutation({
        mutationFn: async (sourceQuestionId?: number) => {
            if (!selectedAttemptId) {
                throw new Error("Please select a candidate attempt first.");
            }
            const parsedMax = Number(customMaxScore);
            return examInterviewApi.addQuestion(examId, selectedAttemptId, {
                sourceQuestionId,
                questionText: sourceQuestionId ? undefined : customQuestionText.trim(),
                questionType: sourceQuestionId ? undefined : customQuestionType,
                maxScore: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 10,
            });
        },
        onSuccess: (created) => {
            setCustomQuestionText("");
            setSelectedBankQuestionId("");
            void queryClient.invalidateQueries({
                queryKey: ["exam-interview-questions", examId, selectedAttemptId],
            });
            void queryClient.invalidateQueries({
                queryKey: ["exam-interview-attempts", examId],
            });
            setDisplayedQuestionId(created.id);
            const payload = toStudentPayload(created);
            displayedQuestionRef.current = payload;
            rtc.sendEvent("interview-question", payload);
            toast.success(`Added question #${created.askedOrder} to interview`);
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to add interview question")),
    });

    const updateQuestionMutation = useMutation({
        mutationFn: ({
            questionId,
            payload,
        }: {
            questionId: number;
            payload: {
                score?: number;
                status?: InterviewQuestionStatus;
                interviewerNote?: string;
            };
        }) => examInterviewApi.updateQuestion(examId, selectedAttemptId!, questionId, payload),
        onSuccess: () => {
            void queryClient.invalidateQueries({
                queryKey: ["exam-interview-questions", examId, selectedAttemptId],
            });
            toast.success("Saved interview evaluation");
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to update interview question")),
    });

    const deleteQuestionMutation = useMutation({
        mutationFn: (questionId: number) =>
            examInterviewApi.deleteQuestion(examId, selectedAttemptId!, questionId),
        onSuccess: () => {
            void queryClient.invalidateQueries({
                queryKey: ["exam-interview-questions", examId, selectedAttemptId],
            });
            void queryClient.invalidateQueries({
                queryKey: ["exam-interview-attempts", examId],
            });
            toast.success("Question removed");
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to remove question")),
    });

    const examBankQuestions = examDetailQuery.data?.questions ?? [];

    const scoreSummary = useMemo(() => {
        let total = 0;
        let max = 0;
        for (const q of interviewQuestions) {
            if (q.status === "SKIPPED") continue;
            max += Number(q.maxScore ?? 0);
            if (q.score != null) total += Number(q.score);
        }
        return { total, max };
    }, [interviewQuestions]);

    const hasRemoteVideo = Boolean(
        rtc.remoteStream &&
        rtc.remoteStream.getVideoTracks().some((t) => t.readyState === "live") &&
        rtc.remoteMediaState.camEnabled,
    );

    const pushQuestionToStudent = (q: InterviewQuestionDTO) => {
        setDisplayedQuestionId(q.id);
        const payload = toStudentPayload(q);
        displayedQuestionRef.current = payload;
        rtc.sendEvent("interview-question", payload);
        toast.success(`Displayed Q${q.askedOrder} on candidate screen`);
    };

    const hideQuestionFromStudent = () => {
        setDisplayedQuestionId(null);
        displayedQuestionRef.current = null;
        rtc.sendEvent("interview-question-clear");
        toast.info("Cleared question from candidate screen");
    };

    return (
        <div className="grid gap-4 lg:grid-cols-12">
            {/* Left column: Candidate selector & 2-way Video Stage */}
            <section className="flex flex-col gap-4 lg:col-span-6">
                <div className="rounded-lg border bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <UserRound className="size-4 text-muted-foreground" />
                            <h2 className="text-sm font-semibold">Candidate / Attempt</h2>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Clock className="size-3.5" />
                            <span>Session: {formatElapsed(elapsedSeconds)}</span>
                        </div>
                    </div>

                    {attemptsQuery.isLoading ? (
                        <p className="mt-3 text-sm text-muted-foreground">Loading attempts...</p>
                    ) : attempts.length === 0 ? (
                        <p className="mt-3 rounded-md bg-muted/40 p-3 text-sm text-muted-foreground">
                            No exam attempts found yet. Students must start an attempt before an interview session can begin.
                        </p>
                    ) : (
                        <select
                            className="mt-3 h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            value={selectedAttemptId ?? ""}
                            onChange={(e) => setSelectedAttemptId(Number(e.target.value) || null)}
                        >
                            {attempts.map((a) => (
                                <option key={a.attemptId} value={a.attemptId}>
                                    #{a.attemptId} — {a.studentName} ({a.studentEmail}) [{a.status}] • {a.interviewQuestionCount} Qs
                                </option>
                            ))}
                        </select>
                    )}
                </div>

                {/* Video stage: Candidate (Main) + Interviewer (PiP) */}
                <div className="relative overflow-hidden rounded-lg border bg-slate-950 text-white">
                    <div className="relative aspect-video w-full">
                        <video
                            ref={remoteVideoRef}
                            autoPlay
                            playsInline
                            className="h-full w-full object-cover"
                        />
                        {!hasRemoteVideo && (
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/85 p-4 text-center">
                                <Video className="size-8 text-slate-400" />
                                <p className="text-sm font-medium text-slate-200">
                                    {selectedAttempt
                                        ? `${selectedAttempt.studentName} — ${rtc.status === "live"
                                            ? "Candidate Camera Off"
                                            : RTC_STATUS_LABEL[rtc.status]
                                        }`
                                        : "Select a candidate to start interview"}
                                </p>
                                <p className="max-w-sm text-xs text-slate-400">
                                    {selectedAttempt
                                        ? "Candidate can join from their Assessment Overview → Join Live Interview."
                                        : "Choose an attempt above to open the live WebRTC room."}
                                </p>
                            </div>
                        )}

                        <div className="absolute left-3 top-3 flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded bg-black/65 px-2 py-0.5 text-[11px] font-medium">
                                <Radio className="size-3" />
                                {RTC_STATUS_LABEL[rtc.status]}
                            </span>
                            {rtc.status === "live" && !rtc.remoteMediaState.micEnabled && (
                                <span className="inline-flex items-center gap-1 rounded bg-black/65 px-2 py-0.5 text-[11px]">
                                    <MicOff className="size-3" />
                                    Candidate Muted
                                </span>
                            )}
                        </div>

                        {/* Interviewer local PiP */}
                        <div className="absolute bottom-3 right-3 h-28 w-44 overflow-hidden rounded-md border border-white/20 bg-slate-900 shadow-lg">
                            {rtc.camEnabled && rtc.localStream ? (
                                <video
                                    ref={localVideoRef}
                                    autoPlay
                                    muted
                                    playsInline
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs text-slate-400">
                                    <CameraOff className="size-4" />
                                    <span>Interviewer Cam Off</span>
                                </div>
                            )}
                            <span className="absolute left-1.5 top-1.5 rounded bg-black/60 px-1.5 py-0.5 text-[10px]">
                                You (Interviewer)
                            </span>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900 px-4 py-2.5">
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant={rtc.camEnabled ? "default" : "secondary"}
                                onClick={rtc.toggleCam}
                            >
                                {rtc.camEnabled ? <Camera className="mr-1.5 size-3.5" /> : <CameraOff className="mr-1.5 size-3.5" />}
                                {rtc.camEnabled ? "Cam On" : "Turn On Cam"}
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={rtc.micEnabled ? "secondary" : "destructive"}
                                onClick={rtc.toggleMic}
                            >
                                {rtc.micEnabled ? <Mic className="mr-1.5 size-3.5" /> : <MicOff className="mr-1.5 size-3.5" />}
                                {rtc.micEnabled ? "Mic On" : "Muted"}
                            </Button>
                        </div>
                        <span className="text-xs text-slate-400">
                            Score: <strong className="text-white">{scoreSummary.total.toFixed(1)}</strong> / {scoreSummary.max.toFixed(1)}
                        </span>
                    </div>
                </div>
            </section>

            {/* Right column: Live Question Addition & Scoring */}
            <section className="flex flex-col gap-4 lg:col-span-6">
                <div className="rounded-lg border bg-card p-4">
                    <h2 className="text-sm font-semibold">Add Live Interview Question</h2>

                    {/* Option 1: Pick from Exam's Question Bank */}
                    {examBankQuestions.length > 0 && (
                        <div className="mt-3 flex gap-2">
                            <select
                                className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                value={selectedBankQuestionId}
                                onChange={(e) => setSelectedBankQuestionId(e.target.value)}
                                disabled={!selectedAttemptId}
                            >
                                <option value="">-- Pick a question from this exam --</option>
                                {examBankQuestions.map((q) => (
                                    <option key={q.id} value={q.id}>
                                        [{q.type}] {q.content.slice(0, 80)}
                                    </option>
                                ))}
                            </select>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={!selectedAttemptId || !selectedBankQuestionId || addQuestionMutation.isPending}
                                onClick={() => addQuestionMutation.mutate(Number(selectedBankQuestionId))}
                            >
                                <Plus className="mr-1 size-3.5" />
                                Push
                            </Button>
                        </div>
                    )}

                    {/* Option 2: Type custom live question */}
                    <form
                        className="mt-3 flex flex-col gap-2"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!customQuestionText.trim()) {
                                toast.error("Please enter a question.");
                                return;
                            }
                            addQuestionMutation.mutate(undefined);
                        }}
                    >
                        <textarea
                            className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            placeholder="Type a new oral / follow-up / coding question during the interview..."
                            value={customQuestionText}
                            onChange={(e) => setCustomQuestionText(e.target.value)}
                            disabled={!selectedAttemptId}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                className="h-9 rounded-md border border-input bg-background px-2.5 text-sm outline-none"
                                value={customQuestionType}
                                onChange={(e) => setCustomQuestionType(e.target.value)}
                                disabled={!selectedAttemptId}
                            >
                                <option value="ORAL">Oral</option>
                                <option value="ESSAY">Essay</option>
                                <option value="CODING">Live Coding</option>
                            </select>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                <span>Max pts:</span>
                                <Input
                                    type="number"
                                    min="1"
                                    step="0.5"
                                    className="h-9 w-20"
                                    value={customMaxScore}
                                    onChange={(e) => setCustomMaxScore(e.target.value)}
                                    disabled={!selectedAttemptId}
                                />
                            </div>
                            <Button
                                type="submit"
                                size="sm"
                                className="ml-auto"
                                disabled={!selectedAttemptId || !customQuestionText.trim() || addQuestionMutation.isPending}
                            >
                                <Send className="mr-1.5 size-3.5" />
                                {addQuestionMutation.isPending ? "Adding..." : "Add & Ask"}
                            </Button>
                        </div>
                    </form>
                </div>

                {/* Asked questions & live scoring */}
                <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold">
                            Asked Questions ({interviewQuestions.length})
                        </h2>
                        <span className="text-xs text-muted-foreground">
                            Total: {scoreSummary.total.toFixed(1)} / {scoreSummary.max.toFixed(1)} pts
                        </span>
                    </div>

                    {interviewQuestions.length === 0 ? (
                        <p className="rounded-md bg-muted/40 p-4 text-center text-sm text-muted-foreground">
                            No live questions added for this candidate yet.
                        </p>
                    ) : (
                        <div className="flex flex-col gap-3">
                            {interviewQuestions.map((q) => {
                                const badge = STATUS_BADGE[q.status];
                                return (
                                    <div key={q.id} className="rounded-md border p-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="text-xs font-semibold text-muted-foreground">
                                                        Q{q.askedOrder}
                                                    </span>
                                                    <Badge variant="outline" className="text-[10px]">
                                                        {q.questionType}
                                                    </Badge>
                                                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}>
                                                        {badge.label}
                                                    </span>
                                                </div>
                                                <p className="mt-1.5 text-sm">{q.questionText}</p>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                {displayedQuestionId === q.id ? (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 px-2 text-[11px]"
                                                        onClick={hideQuestionFromStudent}
                                                        title="Hide from candidate screen"
                                                    >
                                                        <EyeOff className="mr-1 size-3" />
                                                        Hide
                                                    </Button>
                                                ) : (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 px-2 text-[11px]"
                                                        onClick={() => pushQuestionToStudent(q)}
                                                        title="Display on candidate screen"
                                                    >
                                                        <Eye className="mr-1 size-3" />
                                                        Show
                                                    </Button>
                                                )}
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="size-7 text-muted-foreground hover:text-destructive"
                                                    onClick={() => deleteQuestionMutation.mutate(q.id)}
                                                    title="Remove question"
                                                >
                                                    <Trash2 className="size-3.5" />
                                                </Button>
                                            </div>
                                        </div>

                                        <div className="mt-3 grid gap-2 sm:grid-cols-12">
                                            <div className="flex items-center gap-1.5 sm:col-span-4">
                                                <Input
                                                    type="number"
                                                    min="0"
                                                    max={q.maxScore}
                                                    step="0.5"
                                                    placeholder="Score"
                                                    className="h-8 text-xs"
                                                    value={draftScores[q.id] ?? ""}
                                                    onChange={(e) =>
                                                        setDraftScores((prev) => ({ ...prev, [q.id]: e.target.value }))
                                                    }
                                                />
                                                <span className="shrink-0 text-xs text-muted-foreground">/ {q.maxScore}</span>
                                            </div>
                                            <Input
                                                placeholder="Interviewer private note..."
                                                className="h-8 text-xs sm:col-span-5"
                                                value={draftNotes[q.id] ?? ""}
                                                onChange={(e) =>
                                                    setDraftNotes((prev) => ({ ...prev, [q.id]: e.target.value }))
                                                }
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="secondary"
                                                className="h-8 text-xs sm:col-span-3"
                                                disabled={updateQuestionMutation.isPending}
                                                onClick={() => {
                                                    const rawScore = draftScores[q.id];
                                                    const numericScore = rawScore !== "" ? Number(rawScore) : undefined;
                                                    updateQuestionMutation.mutate({
                                                        questionId: q.id,
                                                        payload: {
                                                            score: numericScore,
                                                            status: "COMPLETED",
                                                            interviewerNote: draftNotes[q.id] ?? "",
                                                        },
                                                    });
                                                }}
                                            >
                                                <CheckCircle2 className="mr-1 size-3.5" />
                                                Save
                                            </Button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
}
