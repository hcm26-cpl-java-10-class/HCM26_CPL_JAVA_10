import React, { useEffect, useMemo, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    ArrowLeft,
    Camera,
    CameraOff,
    CheckCircle2,
    Clock,
    Hash,
    LogOut,
    MessageSquare,
    Mic,
    MicOff,
    PhoneCall,
    PhoneOff,
    Radio,
    RefreshCw,
    User,
    Users,
    Video,
} from "lucide-react";
import { toast } from "sonner";
import { interviewSessionApi } from "@/api/features/interview-session.api";
import { useLiveInterviewRtc, type LiveInterviewRtcStatus } from "@/hooks/useLiveInterviewRtc";
import type { InterviewJoinResponseDTO } from "@/types/features/interview-session";

const RTC_STATUS_LABEL: Record<LiveInterviewRtcStatus, string> = {
    off: "Disconnected",
    connecting: "Connecting...",
    waiting: "Waiting for teacher",
    live: "Live 1-1",
    error: "Connection denied",
};

export const StudentInterviewWaitingPage: React.FC = () => {
    const { sessionId } = useParams<{ sessionId: string }>();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const numericSessionId = Number(sessionId);
    const isValidSessionId = Number.isInteger(numericSessionId) && numericSessionId > 0;

    const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
    const localVideoRef = useRef<HTMLVideoElement | null>(null);

    const participationQuery = useQuery<InterviewJoinResponseDTO>({
        queryKey: ["student-interview-participation", numericSessionId],
        queryFn: () => interviewSessionApi.getMyParticipation(numericSessionId),
        enabled: isValidSessionId,
        retry: false,
        refetchInterval: (query) => {
            const d = query.state.data;
            if (!d) return false;
            if (
                d.sessionStatus === "COMPLETED" ||
                d.sessionStatus === "CANCELLED" ||
                d.participantStatus === "COMPLETED" ||
                d.participantStatus === "CANCELLED"
            ) {
                return false;
            }
            return 3000;
        },
    });

    const data = participationQuery.data;
    const isSessionEnded =
        data?.sessionStatus === "COMPLETED" || data?.sessionStatus === "CANCELLED";
    const isInLiveCall = Boolean(
        data &&
        !isSessionEnded &&
        data.participantStatus === "IN_INTERVIEW",
    );

    const rtc = useLiveInterviewRtc({
        sessionId: data?.sessionId,
        participantId: data?.participantId,
        role: "STUDENT",
        enabled: isInLiveCall,
        initialCamEnabled: true,
        initialMicEnabled: true,
        onCallEnded: () => {
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-participation", numericSessionId],
            });
            toast.info("The live interview call ended.");
        },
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
    }, [rtc.remoteStream, isInLiveCall]);

    useEffect(() => {
        const el = localVideoRef.current;
        if (!el) return;
        el.srcObject = rtc.localStream;
        if (rtc.localStream) void el.play().catch(() => undefined);
    }, [rtc.localStream, rtc.camEnabled, isInLiveCall]);

    const enterCallMutation = useMutation({
        mutationFn: () => interviewSessionApi.enterLiveCall(numericSessionId),
        onSuccess: () => {
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-participation", numericSessionId],
            });
            toast.success("Joined live 1-1 interview call");
        },
        onError: () => {
            toast.error("Unable to join the live call right now.");
        },
    });

    const leaveCallMutation = useMutation({
        mutationFn: () => interviewSessionApi.leaveLiveCall(numericSessionId),
        onSuccess: () => {
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-participation", numericSessionId],
            });
            toast.info("Left the live call and returned to the waiting room.");
        },
        onError: () => {
            toast.error("Unable to leave the live call right now.");
        },
    });

    const leaveMutation = useMutation({
        mutationFn: () => interviewSessionApi.leaveSession(numericSessionId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["student-interviews"] });
            queryClient.invalidateQueries({ queryKey: ["student-interview-invitations"] });
            toast.success("Left the interview waiting room.");
            navigate("/student/interviews");
        },
        onError: () => {
            toast.error("Unable to leave the interview room right now.");
        },
    });

    const hasRemoteVideo = useMemo(
        () =>
            Boolean(
                rtc.remoteStream &&
                rtc.remoteStream.getVideoTracks().some((t) => t.readyState === "live") &&
                rtc.remoteMediaState.camEnabled,
            ),
        [rtc.remoteStream, rtc.remoteMediaState.camEnabled],
    );

    if (!isValidSessionId) {
        return (
            <div className="max-w-3xl mx-auto p-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                    <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold">
                        <AlertCircle className="w-5 h-5" />
                        Invalid interview session
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        The requested interview session link is invalid.
                    </p>
                    <button
                        type="button"
                        onClick={() => navigate("/student/interviews")}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        Back to Live Interviews
                    </button>
                </div>
            </div>
        );
    }

    if (participationQuery.isLoading) {
        return (
            <div className="max-w-4xl mx-auto p-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-600 dark:text-slate-400">
                    Restoring your interview waiting room...
                </div>
            </div>
        );
    }

    if (participationQuery.isError || !participationQuery.data) {
        return (
            <div className="max-w-3xl mx-auto p-6">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                    <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold">
                        <AlertCircle className="w-5 h-5" />
                        Unable to restore interview room
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        You have not joined this interview session yet, or your access is no longer active.
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                        <button
                            type="button"
                            onClick={() => navigate("/student/interviews")}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back to Live Interviews
                        </button>
                        <button
                            type="button"
                            onClick={() => participationQuery.refetch()}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-sm font-medium"
                        >
                            <RefreshCw className="w-4 h-4" />
                            Retry
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    if (!data) {
        return null;
    }

    return (
        <div className="max-w-4xl mx-auto p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                    type="button"
                    onClick={() => navigate("/student/interviews")}
                    className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Live Interviews
                </button>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => participationQuery.refetch()}
                        disabled={participationQuery.isFetching}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Refresh Status
                    </button>
                    <button
                        type="button"
                        onClick={() => leaveMutation.mutate()}
                        disabled={leaveMutation.isPending}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium disabled:opacity-50"
                    >
                        <LogOut className="w-3.5 h-3.5" />
                        {leaveMutation.isPending ? "Leaving..." : "Leave Room"}
                    </button>
                </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                                {data.sessionStatus}
                            </span>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                Participant: {data.participantStatus}
                            </span>
                        </div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                            {data.title}
                        </h1>
                        <p className="text-sm text-slate-600 dark:text-slate-400 flex items-center gap-2">
                            <User className="w-4 h-4" />
                            Host: {data.ownerName}
                        </p>
                    </div>

                    <div className="flex flex-col items-end gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3">
                        <span className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Room Code
                        </span>
                        <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <Hash className="w-4 h-4" />
                            {data.roomCode}
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            Queue Position
                        </div>
                        <div className="text-xl font-bold text-slate-900 dark:text-slate-100">
                            #{data.queueOrder}
                        </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" />
                            Waiting Status
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {data.participantStatus === "CALLED"
                                ? "You are being called by the teacher"
                                : data.participantStatus === "IN_INTERVIEW"
                                  ? "Interview in progress"
                                  : "Waiting for the teacher to admit you"}
                        </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <MessageSquare className="w-3.5 h-3.5" />
                            Prepared Questions
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {data.allowQuestionNavigation
                                ? `${data.questions.length} question(s) visible`
                                : "Hidden until live session"}
                        </div>
                    </div>
                </div>
            </div>

            {/* Phase E: Incoming 1-1 Call Notification */}
            {!isSessionEnded && data.participantStatus === "CALLED" && (
                <div className="rounded-xl border-2 border-slate-900 dark:border-slate-100 bg-white dark:bg-slate-900 p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                            <PhoneCall className="w-3.5 h-3.5" />
                            Incoming 1-1 Interview Call
                        </span>
                        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                            The teacher is calling you into the live interview room
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                            Click below to enable your camera and microphone and start the 2-way WebRTC call.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => enterCallMutation.mutate()}
                        disabled={enterCallMutation.isPending}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-semibold disabled:opacity-50"
                    >
                        <Video className="w-4 h-4" />
                        {enterCallMutation.isPending ? "Joining Call..." : "Join Live Call"}
                    </button>
                </div>
            )}

            {/* Phase E: Active 2-Way WebRTC 1-1 Call Stage */}
            {isInLiveCall && (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white">
                    <div className="relative aspect-video w-full">
                        <video
                            ref={remoteVideoRef}
                            autoPlay
                            playsInline
                            className="h-full w-full object-cover"
                        />

                        {!hasRemoteVideo && (
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/85 p-6 text-center">
                                <Video className="w-9 h-9 text-slate-400" />
                                <p className="text-sm font-semibold text-slate-100">
                                    {data.ownerName} —{" "}
                                    {rtc.status === "live"
                                        ? "Teacher Camera Off"
                                        : RTC_STATUS_LABEL[rtc.status]}
                                </p>
                                <p className="max-w-sm text-xs text-slate-400">
                                    Connected to 1-1 interview room. Audio/video will stream automatically when both peers are ready.
                                </p>
                            </div>
                        )}

                        <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded bg-black/65 px-2.5 py-1 text-[11px] font-medium">
                                <Radio className="w-3 h-3" />
                                {RTC_STATUS_LABEL[rtc.status]}
                            </span>
                            {rtc.status === "live" && !rtc.remoteMediaState.micEnabled && (
                                <span className="inline-flex items-center gap-1 rounded bg-black/65 px-2 py-1 text-[11px]">
                                    <MicOff className="w-3 h-3" />
                                    Teacher Muted
                                </span>
                            )}
                        </div>

                        {/* Student Self PiP */}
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
                                    <CameraOff className="w-4 h-4" />
                                    <span>Your Cam Off</span>
                                </div>
                            )}
                            <span className="absolute left-1.5 top-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px]">
                                You
                            </span>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900 px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={rtc.toggleCam}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                            >
                                {rtc.camEnabled ? (
                                    <Camera className="w-3.5 h-3.5" />
                                ) : (
                                    <CameraOff className="w-3.5 h-3.5" />
                                )}
                                {rtc.camEnabled ? "Cam On" : "Cam Off"}
                            </button>
                            <button
                                type="button"
                                onClick={rtc.toggleMic}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                                    rtc.micEnabled
                                        ? "border border-white/20 bg-white/10 text-white hover:bg-white/20"
                                        : "bg-red-600 text-white hover:bg-red-700"
                                }`}
                            >
                                {rtc.micEnabled ? (
                                    <Mic className="w-3.5 h-3.5" />
                                ) : (
                                    <MicOff className="w-3.5 h-3.5" />
                                )}
                                {rtc.micEnabled ? "Mic On" : "Muted"}
                            </button>
                            <button
                                type="button"
                                onClick={rtc.reconnect}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-transparent px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                            >
                                <RefreshCw className="w-3.5 h-3.5" />
                                Reconnect
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => leaveCallMutation.mutate()}
                            disabled={leaveCallMutation.isPending}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                        >
                            <PhoneOff className="w-3.5 h-3.5" />
                            {leaveCallMutation.isPending ? "Leaving Call..." : "Leave Call"}
                        </button>
                    </div>
                </div>
            )}

            {/* Phase E: Completed State */}
            {(data.participantStatus === "COMPLETED" || data.sessionStatus === "COMPLETED") && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-2">
                    <CheckCircle2 className="w-7 h-7 mx-auto text-slate-900 dark:text-slate-100" />
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        Interview Completed
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        Your live interview call has finished and WebRTC connections have been closed.
                    </p>
                </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Interview Questions Preview
                </h2>
                {!data.allowQuestionNavigation ? (
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        The teacher has disabled question preview for this session. Questions will appear once your live interview starts.
                    </p>
                ) : data.questions.length === 0 ? (
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        No pre-assigned questions have been added to this session yet.
                    </p>
                ) : (
                    <ol className="space-y-3">
                        {data.questions.map((question, index) => (
                            <li
                                key={question.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1.5"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                        Question {index + 1} · {question.questionType}
                                    </span>
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                        Max {question.maxScore} pts
                                        {question.timeLimitSeconds
                                            ? ` · ${question.timeLimitSeconds}s`
                                            : ""}
                                    </span>
                                </div>
                                <p className="text-sm text-slate-900 dark:text-slate-100">
                                    {question.questionText}
                                </p>
                            </li>
                        ))}
                    </ol>
                )}
            </div>
        </div>
    );
};

export default StudentInterviewWaitingPage;
