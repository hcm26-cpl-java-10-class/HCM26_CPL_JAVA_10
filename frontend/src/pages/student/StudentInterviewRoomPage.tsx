import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
    ArrowLeft,
    Camera,
    CameraOff,
    MessageSquareText,
    Mic,
    MicOff,
    PhoneOff,
    Radio,
    UserRound,
    Video,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import {
    examInterviewApi,
    type StudentInterviewQuestionDTO,
} from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useExamInterviewRtc, type InterviewRtcStatus } from "@/hooks/useExamInterviewRtc";
import type { InterviewSignalingMessage } from "@/lib/exam-interview-rtc";
import { getErrorMessage } from "@/pages/management/exam/examConfig";

const STATUS_LABEL: Record<InterviewRtcStatus, string> = {
    off: "Disconnected",
    connecting: "Connecting...",
    waiting: "Waiting for interviewer",
    live: "Live",
    error: "Connection denied",
};

export default function StudentInterviewRoomPage() {
    const { examId: rawExamId = "" } = useParams<{ examId: string }>();
    const examId = Number(rawExamId);
    const validExamId = Number.isInteger(examId) && examId > 0;
    const navigate = useNavigate();

    const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
    const localVideoRef = useRef<HTMLVideoElement | null>(null);

    const [activeQuestion, setActiveQuestion] = useState<StudentInterviewQuestionDTO | null>(null);
    const [askedQuestions, setAskedQuestions] = useState<StudentInterviewQuestionDTO[]>([]);
    const [scratchNote, setScratchNote] = useState("");

    const sessionQuery = useQuery({
        queryKey: ["student-interview-session", examId],
        queryFn: () => examInterviewApi.getStudentCurrent(examId),
        enabled: validExamId,
        retry: false,
        // Live questions arrive over the socket; a background refetch must not overwrite them.
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        staleTime: Infinity,
    });

    const session = sessionQuery.data;

    const initializedRef = useRef(false);
    useEffect(() => {
        if (!session || initializedRef.current) return;
        initializedRef.current = true;
        setActiveQuestion(session.activeQuestion);
        setAskedQuestions(session.questions);
    }, [session]);

    const handleRealtimeEvent = useCallback((message: InterviewSignalingMessage) => {
        if (message.type === "interview-question" && message.payload) {
            const incoming = message.payload as StudentInterviewQuestionDTO;
            setActiveQuestion(incoming);
            setAskedQuestions((prev) => {
                const exists = prev.some((q) => q.id === incoming.id);
                if (exists) {
                    return prev.map((q) => (q.id === incoming.id ? incoming : q));
                }
                return [...prev, incoming];
            });
            toast.info(`New interview question #${incoming.askedOrder}`);
        } else if (message.type === "interview-question-clear") {
            setActiveQuestion(null);
        }
    }, []);

    const rtc = useExamInterviewRtc({
        attemptId: session?.attemptId,
        role: "STUDENT",
        enabled: Boolean(session?.attemptId),
        initialCamEnabled: true,
        initialMicEnabled: true,
        onEvent: handleRealtimeEvent,
    });

    useEffect(() => {
        if (rtc.mediaError) {
            toast.warning(rtc.mediaError);
        }
    }, [rtc.mediaError]);

    useEffect(() => {
        const el = remoteVideoRef.current;
        if (!el) return;
        el.srcObject = rtc.remoteStream;
        if (rtc.remoteStream) void el.play().catch(() => undefined);
    }, [rtc.remoteStream, session]);

    // The local <video> is unmounted while the camera is off, so re-bind when it is toggled back on.
    useEffect(() => {
        const el = localVideoRef.current;
        if (!el) return;
        el.srcObject = rtc.localStream;
        if (rtc.localStream) void el.play().catch(() => undefined);
    }, [rtc.localStream, rtc.camEnabled, session]);

    const hasRemoteVideo = Boolean(
        rtc.remoteStream &&
        rtc.remoteStream.getVideoTracks().some((t) => t.readyState === "live") &&
        rtc.remoteMediaState.camEnabled,
    );

    return (
        <MainLayout pathName={{ exams: "Assessments", interview: "Live Interview" }}>
            <div className="mx-auto max-w-6xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                    <div className="flex items-center gap-3">
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => navigate(`/student/exams/${examId}/prepare`)}
                        >
                            <ArrowLeft className="mr-1.5 size-4" />
                            Back
                        </Button>
                        <div>
                            <h1 className="text-base font-semibold">
                                {session?.examTitle ?? "Live Interview Room"}
                            </h1>
                            {session && (
                                <p className="text-xs text-muted-foreground">
                                    Attempt #{session.attemptId} · {session.attemptStatus.replaceAll("_", " ")}
                                </p>
                            )}
                        </div>
                    </div>

                    <Badge
                        variant={rtc.status === "live" ? "default" : "outline"}
                        className="gap-1.5"
                    >
                        <Radio className="size-3" />
                        {STATUS_LABEL[rtc.status]}
                    </Badge>
                </div>

                {sessionQuery.isLoading && (
                    <div className="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground">
                        Joining interview room...
                    </div>
                )}

                {sessionQuery.isError && (
                    <div className="rounded-xl border bg-card p-6 text-center">
                        <p className="text-sm font-medium">Unable to join interview room</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                            {getErrorMessage(
                                sessionQuery.error,
                                "You must start an exam attempt before joining the live interview.",
                            )}
                        </p>
                        <Button
                            className="mt-4"
                            variant="outline"
                            onClick={() => navigate(`/student/exams/${examId}/prepare`)}
                        >
                            Go to Assessment Overview
                        </Button>
                    </div>
                )}

                {session && (
                    <div className="grid gap-4 lg:grid-cols-12">
                        {/* Left: Video stage + active question banner */}
                        <section className="flex flex-col gap-4 lg:col-span-7">
                            <div className="relative overflow-hidden rounded-xl border bg-slate-950 text-white">
                                <div className="relative aspect-video w-full">
                                    <video
                                        ref={remoteVideoRef}
                                        autoPlay
                                        playsInline
                                        className="h-full w-full object-cover"
                                    />

                                    {!hasRemoteVideo && (
                                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/90 p-4 text-center">
                                            <Video className="size-8 text-slate-400" />
                                            <p className="text-sm font-medium text-slate-200">
                                                {rtc.status === "live"
                                                    ? "Interviewer camera is off"
                                                    : STATUS_LABEL[rtc.status]}
                                            </p>
                                            <p className="max-w-xs text-xs text-slate-400">
                                                Keep your camera and microphone ready. Audio & video will connect automatically when the interviewer joins.
                                            </p>
                                        </div>
                                    )}

                                    {!rtc.remoteMediaState.micEnabled && (
                                        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded bg-slate-900/80 px-2 py-1 text-xs text-slate-200">
                                            <MicOff className="size-3" />
                                            Interviewer Muted
                                        </span>
                                    )}

                                    {/* Student local PiP */}
                                    <div className="absolute bottom-3 right-3 h-28 w-44 overflow-hidden rounded-lg border border-white/20 bg-slate-900 shadow-lg">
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
                                                <span>Camera Off</span>
                                            </div>
                                        )}
                                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px]">
                                            <UserRound className="size-2.5" />
                                            You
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
                                            {rtc.camEnabled ? (
                                                <Camera className="mr-1.5 size-3.5" />
                                            ) : (
                                                <CameraOff className="mr-1.5 size-3.5" />
                                            )}
                                            {rtc.camEnabled ? "Cam On" : "Cam Off"}
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant={rtc.micEnabled ? "secondary" : "destructive"}
                                            onClick={rtc.toggleMic}
                                        >
                                            {rtc.micEnabled ? (
                                                <Mic className="mr-1.5 size-3.5" />
                                            ) : (
                                                <MicOff className="mr-1.5 size-3.5" />
                                            )}
                                            {rtc.micEnabled ? "Mic On" : "Muted"}
                                        </Button>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="border-white/20 bg-transparent text-white hover:bg-white/10"
                                        onClick={() => navigate(`/student/exams/${examId}/prepare`)}
                                    >
                                        <PhoneOff className="mr-1.5 size-3.5" />
                                        Leave
                                    </Button>
                                </div>
                            </div>

                            {/* Live Question Overlay Card */}
                            <div className="rounded-xl border bg-card p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <MessageSquareText className="size-4 text-muted-foreground" />
                                        <h2 className="text-sm font-semibold">Current Live Question</h2>
                                    </div>
                                    {activeQuestion && (
                                        <Badge variant="default" className="text-[11px]">
                                            Q{activeQuestion.askedOrder} · {activeQuestion.questionType}
                                        </Badge>
                                    )}
                                </div>

                                {activeQuestion ? (
                                    <div className="mt-3 rounded-lg border bg-muted/30 p-4">
                                        <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed">
                                            {activeQuestion.questionText}
                                        </p>
                                        {activeQuestion.topic && (
                                            <p className="mt-2 text-xs text-muted-foreground">
                                                Topic: {activeQuestion.topic}
                                            </p>
                                        )}
                                    </div>
                                ) : (
                                    <p className="mt-3 rounded-lg bg-muted/40 p-4 text-sm text-muted-foreground">
                                        Waiting for the interviewer to display a question on screen...
                                    </p>
                                )}
                            </div>
                        </section>

                        {/* Right: Scratchpad + Question history */}
                        <section className="flex flex-col gap-4 lg:col-span-5">
                            <div className="rounded-xl border bg-card p-4">
                                <h2 className="text-sm font-semibold">Your Scratchpad / Code Notes</h2>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Use this space to draft notes or code snippets while answering.
                                </p>
                                <textarea
                                    className="mt-3 min-h-36 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    placeholder="Type notes or code here..."
                                    value={scratchNote}
                                    onChange={(e) => setScratchNote(e.target.value)}
                                />
                            </div>

                            <div className="rounded-xl border bg-card p-4">
                                <h2 className="text-sm font-semibold">
                                    Questions Asked ({askedQuestions.length})
                                </h2>
                                {askedQuestions.length === 0 ? (
                                    <p className="mt-3 text-sm text-muted-foreground">
                                        No questions have been asked yet.
                                    </p>
                                ) : (
                                    <div className="mt-3 flex flex-col gap-2.5">
                                        {askedQuestions.map((q) => (
                                            <div
                                                key={q.id}
                                                className={`rounded-lg border p-3 ${activeQuestion?.id === q.id
                                                        ? "border-slate-900 bg-muted/40 dark:border-slate-100"
                                                        : ""
                                                    }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-xs font-semibold text-muted-foreground">
                                                        Q{q.askedOrder} · {q.questionType}
                                                    </span>
                                                    <Badge variant="outline" className="text-[10px]">
                                                        {q.status}
                                                    </Badge>
                                                </div>
                                                <p className="mt-1.5 whitespace-pre-wrap text-sm">
                                                    {q.questionText}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>
                )}
            </div>
        </MainLayout>
    );
}
