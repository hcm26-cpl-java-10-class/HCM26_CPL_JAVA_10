import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Camera,
    CameraOff,
    CheckCircle2,
    Clock,
    Mic,
    MicOff,
    Plus,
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
import { getErrorMessage } from "../examConfig";

const STATUS_BADGE: Record<InterviewQuestionStatus, { label: string; className: string }> = {
    PENDING: { label: "Pending", className: "bg-slate-100 text-slate-700" },
    ASKING: { label: "Asking", className: "bg-blue-100 text-blue-700" },
    COMPLETED: { label: "Completed", className: "bg-emerald-100 text-emerald-700" },
    SKIPPED: { label: "Skipped", className: "bg-amber-100 text-amber-700" },
};

function formatElapsed(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ExamInterviewPanel({ examId }: { examId: number }) {
    const queryClient = useQueryClient();

    const [selectedAttemptId, setSelectedAttemptId] = useState<number | null>(null);
    const [camEnabled, setCamEnabled] = useState(false);
    const [micEnabled, setMicEnabled] = useState(true);
    const [localStream, setLocalStream] = useState<MediaStream | null>(null);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);

    // Phase 2 hook integration point: assign remote candidate stream here.
    const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
    const localVideoRef = useRef<HTMLVideoElement | null>(null);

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

    const attempts: InterviewAttemptSummaryDTO[] = attemptsQuery.data ?? [];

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

    const interviewQuestions: InterviewQuestionDTO[] = questionsQuery.data ?? [];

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

    // Local interviewer camera/mic preview (Phase 2 will attach tracks to RTCPeerConnection).
    useEffect(() => {
        if (!camEnabled) {
            localStream?.getTracks().forEach((t) => t.stop());
            setLocalStream(null);
            return;
        }
        let cancelled = false;
        navigator.mediaDevices
            ?.getUserMedia({ video: true, audio: true })
            .then((stream) => {
                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }
                stream.getAudioTracks().forEach((t) => {
                    t.enabled = micEnabled;
                });
                setLocalStream(stream);
            })
            .catch(() => {
                toast.error("Cannot access camera/microphone. Please check browser permissions.");
                setCamEnabled(false);
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [camEnabled]);

    useEffect(() => {
        if (localStream) {
            localStream.getAudioTracks().forEach((t) => {
                t.enabled = micEnabled;
            });
        }
    }, [localStream, micEnabled]);

    useEffect(() => {
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStream;
        }
    }, [localStream]);

    useEffect(() => {
        return () => {
            localStream?.getTracks().forEach((t) => t.stop());
        };
    }, [localStream]);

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
            // Phase 2 hook: emit WebSocket message `{ type: "interview-question", payload: created }` here.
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
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/75 p-4 text-center">
                            <Video className="size-8 text-slate-400" />
                            <p className="text-sm font-medium text-slate-200">
                                {selectedAttempt
                                    ? `Candidate Camera: ${selectedAttempt.studentName}`
                                    : "Select a candidate to start interview"}
                            </p>
                            <p className="max-w-sm text-xs text-slate-400">
                                Remote WebRTC stream slot ready (Phase 2 connects candidate &amp; interviewer streams via /ws/exam-supervisor).
                            </p>
                        </div>

                        {/* Interviewer local PiP */}
                        <div className="absolute bottom-3 right-3 h-28 w-44 overflow-hidden rounded-md border border-white/20 bg-slate-900 shadow-lg">
                            {camEnabled ? (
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
                                variant={camEnabled ? "default" : "secondary"}
                                onClick={() => setCamEnabled((v) => !v)}
                            >
                                {camEnabled ? <Camera className="mr-1.5 size-3.5" /> : <CameraOff className="mr-1.5 size-3.5" />}
                                {camEnabled ? "Cam On" : "Turn On Cam"}
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={micEnabled ? "secondary" : "destructive"}
                                onClick={() => setMicEnabled((v) => !v)}
                            >
                                {micEnabled ? <Mic className="mr-1.5 size-3.5" /> : <MicOff className="mr-1.5 size-3.5" />}
                                {micEnabled ? "Mic On" : "Muted"}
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
