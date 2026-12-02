import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    ArrowLeft,
    Award,
    Camera,
    CameraOff,
    CheckCircle2,
    Clock,
    Hash,
    LogOut,
    MessageSquareText,
    Mic,
    MicOff,
    PhoneCall,
    PhoneOff,
    Radio,
    RefreshCw,
    Save,
    Send,
    User,
    Users,
    Video,
} from "lucide-react";
import { toast } from "sonner";
import { interviewSessionApi } from "@/api/features/interview-session.api";
import { useGroupInterviewRtc } from "@/hooks/useGroupInterviewRtc";
import { useLiveInterviewRtc, type LiveInterviewRtcStatus } from "@/hooks/useLiveInterviewRtc";
import { GroupVideoGrid } from "@/pages/management/exam/interview/components/GroupVideoGrid";
import { InterviewRoomChatCard } from "@/pages/management/exam/interview/components/InterviewRoomChatCard";
import type {
    InterviewAnswerStatus,
    InterviewJoinResponseDTO,
} from "@/types/features/interview-session";

const RTC_STATUS_LABEL: Record<LiveInterviewRtcStatus, string> = {
    off: "Disconnected",
    connecting: "Connecting...",
    waiting: "Waiting for teacher",
    live: "Live",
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
    const autoEnteredCallRef = useRef(false);
    const [draftAnswers, setDraftAnswers] = useState<Record<number, string>>({});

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
            return 2000;
        },
    });

    const data = participationQuery.data;
    const isGroupMode = data?.roomMode === "GROUP";
    const isSessionEnded =
        data?.sessionStatus === "COMPLETED" || data?.sessionStatus === "CANCELLED";
    const isInLiveCall = Boolean(
        data && !isSessionEnded && data.participantStatus === "IN_INTERVIEW",
    );
    const isCompletedView = Boolean(
        data &&
            (data.participantStatus === "COMPLETED" || data.sessionStatus === "COMPLETED"),
    );
    const canViewSessionRoomContent = Boolean(
        data &&
            (isInLiveCall ||
                data.participantStatus === "CALLED" ||
                isCompletedView),
    );

    const qaQuery = useQuery({
        queryKey: ["student-interview-my-qa", numericSessionId],
        queryFn: () => interviewSessionApi.getMyQa(numericSessionId),
        enabled:
            isValidSessionId &&
            canViewSessionRoomContent &&
            typeof interviewSessionApi.getMyQa === "function",
        retry: false,
        refetchInterval: isSessionEnded ? false : 3000,
    });

    const qaData = qaQuery.data;

    useEffect(() => {
        if (!qaData) return;
        setDraftAnswers((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const item of qaData.items) {
                if (next[item.questionId] === undefined && item.answerText != null) {
                    next[item.questionId] = item.answerText;
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [qaData]);

    const rtcOneToOne = useLiveInterviewRtc({
        sessionId: data?.sessionId,
        participantId: data?.participantId,
        role: "STUDENT",
        enabled: Boolean(isInLiveCall && !isGroupMode),
        initialCamEnabled: true,
        initialMicEnabled: true,
        onCallEnded: () => {
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-participation", numericSessionId],
            });
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-my-qa", numericSessionId],
            });
            toast.info("The live interview call ended.");
        },
    });

    const rtcGroup = useGroupInterviewRtc({
        sessionId: data?.sessionId,
        enabled: Boolean(isInLiveCall && isGroupMode),
        initialCamEnabled: true,
        initialMicEnabled: true,
        onCallEnded: () => {
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-participation", numericSessionId],
            });
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-my-qa", numericSessionId],
            });
            toast.info("The group interview call ended.");
        },
    });

    const activeRtcStatus = isGroupMode ? rtcGroup.status : rtcOneToOne.status;
    const activeCamEnabled = isGroupMode ? rtcGroup.camEnabled : rtcOneToOne.camEnabled;
    const activeMicEnabled = isGroupMode ? rtcGroup.micEnabled : rtcOneToOne.micEnabled;
    const activeMediaError = isGroupMode ? rtcGroup.mediaError : rtcOneToOne.mediaError;

    useEffect(() => {
        if (activeMediaError) {
            toast.warning(activeMediaError);
        }
    }, [activeMediaError]);

    useEffect(() => {
        if (isGroupMode) return;
        const el = remoteVideoRef.current;
        if (!el) return;
        el.srcObject = rtcOneToOne.remoteStream;
        if (rtcOneToOne.remoteStream) void el.play().catch(() => undefined);
    }, [isGroupMode, rtcOneToOne.remoteStream, isInLiveCall]);

    useEffect(() => {
        if (isGroupMode) return;
        const el = localVideoRef.current;
        if (!el) return;
        el.srcObject = rtcOneToOne.localStream;
        if (rtcOneToOne.localStream) void el.play().catch(() => undefined);
    }, [isGroupMode, rtcOneToOne.localStream, rtcOneToOne.camEnabled, isInLiveCall]);

    const enterCallMutation = useMutation({
        mutationFn: () => interviewSessionApi.enterLiveCall(numericSessionId),
        onSuccess: (updated) => {
            queryClient.setQueryData(
                ["student-interview-participation", numericSessionId],
                (prev: InterviewJoinResponseDTO | undefined) =>
                    prev
                        ? {
                              ...prev,
                              participantStatus: updated.status,
                          }
                        : prev,
            );
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-participation", numericSessionId],
            });
            void queryClient.invalidateQueries({
                queryKey: ["student-interview-my-qa", numericSessionId],
            });
        },
        onError: () => {
            toast.error("Unable to join the live call right now.");
        },
    });

    useEffect(() => {
        if (!data || isSessionEnded) return;
        if (data.participantStatus === "CALLED") {
            if (!autoEnteredCallRef.current && typeof interviewSessionApi.enterLiveCall === "function") {
                autoEnteredCallRef.current = true;
                enterCallMutation.mutate();
            }
        } else {
            autoEnteredCallRef.current = false;
        }
    }, [data?.participantStatus, isSessionEnded]);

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

    const saveAnswerMutation = useMutation({
        mutationFn: ({
            questionId,
            answerText,
            answerStatus,
        }: {
            questionId: number;
            answerText: string;
            answerStatus: InterviewAnswerStatus;
        }) =>
            interviewSessionApi.saveMyAnswer(numericSessionId, questionId, {
                answerText,
                answerStatus,
            }),
        onSuccess: (updated, vars) => {
            queryClient.setQueryData(["student-interview-my-qa", numericSessionId], updated);
            toast.success(
                vars.answerStatus === "SUBMITTED" ? "Answer submitted" : "Draft saved",
            );
        },
        onError: () => {
            toast.error("Unable to save answer right now.");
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
                rtcOneToOne.remoteStream &&
                rtcOneToOne.remoteStream.getVideoTracks().some((t) => t.readyState === "live") &&
                rtcOneToOne.remoteMediaState.camEnabled,
            ),
        [rtcOneToOne.remoteStream, rtcOneToOne.remoteMediaState.camEnabled],
    );

    const qaItems = qaData?.items ?? [];
    const pushedQuestionSet = useMemo(() => {
        const ids = qaData?.pushedQuestionIds;
        if (ids && ids.length > 0) return new Set(ids);
        return qaData?.activeQuestionId != null ? new Set([qaData.activeQuestionId]) : new Set<number>();
    }, [qaData]);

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

    if (participationQuery.isError || !data) {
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

    const canAnswer =
        !isSessionEnded &&
        (data.participantStatus === "CALLED" || data.participantStatus === "IN_INTERVIEW");

    return (
        <div className="max-w-5xl mx-auto p-6 space-y-6">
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
                        onClick={() => {
                            void participationQuery.refetch();
                            if (typeof interviewSessionApi.getMyQa === "function") {
                                void qaQuery.refetch();
                            }
                        }}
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
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                                {isGroupMode ? "Live Meeting" : "1-on-1"}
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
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
                                ? "You are being called by the host"
                                : data.participantStatus === "IN_INTERVIEW"
                                  ? "Live call in progress"
                                  : isCompletedView
                                    ? "Interview completed"
                                    : isSessionEnded
                                      ? "Session closed"
                                      : "Waiting for the host to accept you"}
                        </div>
                        {!canViewSessionRoomContent && !isSessionEnded && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 pt-0.5">
                                You will enter the live room with your camera and microphone automatically as soon as the host clicks Accept.
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Auto-connect banner when legacy CALLED state arrives */}
            {!isSessionEnded && data.participantStatus === "CALLED" && (
                <div className="rounded-xl border-2 border-slate-900 dark:border-slate-100 bg-white dark:bg-slate-900 p-6 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                            <PhoneCall className="w-3.5 h-3.5" />
                            {isGroupMode ? "Admitted to Live Meeting" : "Admitted to Interview"}
                        </span>
                        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                            The host accepted you — connecting you into the live room...
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                            Enabling your camera and microphone automatically.
                        </p>
                    </div>
                    {enterCallMutation.isError && (
                        <button
                            type="button"
                            onClick={() => enterCallMutation.mutate()}
                            disabled={enterCallMutation.isPending}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-semibold disabled:opacity-50"
                        >
                            <Video className="w-4 h-4" />
                            Retry Connection
                        </button>
                    )}
                </div>
            )}

            {/* Active Video Call Stage (1-on-1 or Group Grid) */}
            {isInLiveCall && (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white">
                    {isGroupMode ? (
                        <div className="min-h-72 bg-slate-950">
                            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs">
                                <span className="inline-flex items-center gap-1.5">
                                    <Radio className="w-3 h-3" />
                                    Live Meeting ({1 + rtcGroup.remotePeers.length} participants)
                                </span>
                                <span className="text-slate-400">{RTC_STATUS_LABEL[activeRtcStatus]}</span>
                            </div>
                            <GroupVideoGrid
                                localStream={rtcGroup.localStream}
                                localCamEnabled={rtcGroup.camEnabled}
                                localMicEnabled={rtcGroup.micEnabled}
                                localLabel="You (Student)"
                                remotePeers={rtcGroup.remotePeers}
                                statusLabel={RTC_STATUS_LABEL[activeRtcStatus]}
                                waitingTitle={`Waiting for ${data.ownerName || "host"}`}
                                waitingSubtitle="Video and audio will connect automatically once the host stream is ready."
                            />
                        </div>
                    ) : (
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
                                        {rtcOneToOne.status === "live"
                                            ? "Teacher Camera Off"
                                            : RTC_STATUS_LABEL[rtcOneToOne.status]}
                                    </p>
                                    <p className="max-w-sm text-xs text-slate-400">
                                        Connected to 1-1 interview room. Audio/video will stream automatically when both peers are ready.
                                    </p>
                                </div>
                            )}

                            <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded bg-black/65 px-2.5 py-1 text-[11px] font-medium">
                                    <Radio className="w-3 h-3" />
                                    {RTC_STATUS_LABEL[rtcOneToOne.status]}
                                </span>
                                {rtcOneToOne.status === "live" && !rtcOneToOne.remoteMediaState.micEnabled && (
                                    <span className="inline-flex items-center gap-1 rounded bg-black/65 px-2 py-1 text-[11px]">
                                        <MicOff className="w-3 h-3" />
                                        Teacher Muted
                                    </span>
                                )}
                            </div>

                            <div className="absolute bottom-3 right-3 h-28 w-44 overflow-hidden rounded-lg border border-white/20 bg-slate-900 shadow-lg">
                                {rtcOneToOne.camEnabled && rtcOneToOne.localStream ? (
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
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900 px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={isGroupMode ? rtcGroup.toggleCam : rtcOneToOne.toggleCam}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                            >
                                {activeCamEnabled ? (
                                    <Camera className="w-3.5 h-3.5" />
                                ) : (
                                    <CameraOff className="w-3.5 h-3.5" />
                                )}
                                {activeCamEnabled ? "Cam On" : "Cam Off"}
                            </button>
                            <button
                                type="button"
                                onClick={isGroupMode ? rtcGroup.toggleMic : rtcOneToOne.toggleMic}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
                                    activeMicEnabled
                                        ? "border border-white/20 bg-white/10 text-white hover:bg-white/20"
                                        : "bg-red-600 text-white hover:bg-red-700"
                                }`}
                            >
                                {activeMicEnabled ? (
                                    <Mic className="w-3.5 h-3.5" />
                                ) : (
                                    <MicOff className="w-3.5 h-3.5" />
                                )}
                                {activeMicEnabled ? "Mic On" : "Muted"}
                            </button>
                            <button
                                type="button"
                                onClick={isGroupMode ? rtcGroup.reconnect : rtcOneToOne.reconnect}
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

            {/* Two-way Room Comments / Chat (only after host admits student into the call) */}
            {canViewSessionRoomContent && (
                <InterviewRoomChatCard
                    sessionId={numericSessionId}
                    enabled={Boolean(data)}
                    disabled={isSessionEnded}
                />
            )}

            {/* Completed Banner */}
            {(data.participantStatus === "COMPLETED" || data.sessionStatus === "COMPLETED") && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-2">
                    <CheckCircle2 className="w-7 h-7 mx-auto text-slate-900 dark:text-slate-100" />
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                        Interview Completed
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        Your live interview call has finished. You can review your answers, score, and teacher comments below.
                    </p>
                </div>
            )}

            {/* Phase G: Teacher Overall Comment & Score Summary (only after admitted) */}
            {canViewSessionRoomContent &&
                qaData &&
                (qaData.totalScore != null || qaData.overallFeedback) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                            <MessageSquareText className="w-4 h-4" />
                            Teacher Evaluation & Comments
                        </div>
                        {qaData.totalScore != null && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">
                                <Award className="w-3.5 h-3.5" />
                                Score: {qaData.totalScore.toFixed(2)} / 10
                            </span>
                        )}
                    </div>
                    {qaData.overallFeedback && (
                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-800 dark:text-slate-200">
                            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                                Overall Teacher Comment
                            </span>
                            {qaData.overallFeedback}
                        </div>
                    )}
                </div>
            )}

            {/* Phase F & G: Student Questions, Answer Persistence & Per-Question Teacher Comments (hidden while waiting) */}
            {canViewSessionRoomContent && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {qaItems.length > 0 ? "Interview Questions & Answers" : "Interview Questions Preview"}
                </h2>

                {qaItems.length > 0 ? (
                    <ol className="space-y-4">
                        {qaItems.map((item, index) => {
                            const isActive = pushedQuestionSet.has(item.questionId);
                            const value = draftAnswers[item.questionId] ?? "";
                            const isCoding = item.questionType === "CODING";

                            return (
                                <li
                                    key={item.questionId}
                                    className={`rounded-lg border p-4 space-y-3 ${
                                        isActive
                                            ? "border-slate-900 dark:border-slate-100 bg-slate-50/70 dark:bg-slate-950/60"
                                            : "border-slate-200 dark:border-slate-800"
                                    }`}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                                                Question {item.displayOrder || index + 1} · {item.questionType}
                                            </span>
                                            {isActive && (
                                                <span className="rounded px-2 py-0.5 text-[10px] font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                                                    Active Question
                                                </span>
                                            )}
                                            {item.answerStatus && (
                                                <span className="rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[10px] font-medium">
                                                    {item.answerStatus}
                                                </span>
                                            )}
                                        </div>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                            {item.score != null
                                                ? `Graded: ${item.score} / ${item.maxScore} pts`
                                                : `Max ${item.maxScore} pts`}
                                        </span>
                                    </div>

                                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                                        {item.questionText}
                                    </p>

                                    {canAnswer ? (
                                        <div className="space-y-2">
                                            <textarea
                                                aria-label={`Answer for Question ${item.displayOrder || index + 1}`}
                                                className={`w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none ${
                                                    isCoding ? "min-h-36 font-mono text-xs" : "min-h-24"
                                                }`}
                                                placeholder={
                                                    isCoding
                                                        ? "Write your code solution here..."
                                                        : item.questionType === "ORAL"
                                                          ? "Optional notes / key points for your oral answer..."
                                                          : "Write your essay answer here..."
                                                }
                                                value={value}
                                                onChange={(e) =>
                                                    setDraftAnswers((prev) => ({
                                                        ...prev,
                                                        [item.questionId]: e.target.value,
                                                    }))
                                                }
                                            />
                                            <div className="flex flex-wrap justify-end gap-2">
                                                <button
                                                    type="button"
                                                    disabled={saveAnswerMutation.isPending}
                                                    onClick={() =>
                                                        saveAnswerMutation.mutate({
                                                            questionId: item.questionId,
                                                            answerText: value,
                                                            answerStatus: "DRAFT",
                                                        })
                                                    }
                                                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                                                >
                                                    <Save className="w-3.5 h-3.5" />
                                                    Save Draft
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={saveAnswerMutation.isPending}
                                                    onClick={() =>
                                                        saveAnswerMutation.mutate({
                                                            questionId: item.questionId,
                                                            answerText: value,
                                                            answerStatus: "SUBMITTED",
                                                        })
                                                    }
                                                    className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 px-3 py-1.5 text-xs font-medium"
                                                >
                                                    <Send className="w-3.5 h-3.5" />
                                                    Submit Answer
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        item.answerText && (
                                            <div className="rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs">
                                                <span className="block font-semibold text-slate-500 mb-1">
                                                    Your Answer ({item.answerStatus ?? "SAVED"})
                                                </span>
                                                <pre className="whitespace-pre-wrap font-sans text-slate-900 dark:text-slate-100">
                                                    {item.answerText}
                                                </pre>
                                            </div>
                                        )
                                    )}

                                    {item.feedback && (
                                        <div className="rounded-md border border-slate-300 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/60 p-3 text-xs">
                                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                                                Teacher Comment:
                                            </span>{" "}
                                            <span className="text-slate-700 dark:text-slate-300">
                                                {item.feedback}
                                            </span>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                ) : !data.allowQuestionNavigation ? (
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        The teacher has disabled question preview for this session. Questions will appear once the teacher pushes them during your live interview.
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
            )}
        </div>
    );
};

export default StudentInterviewWaitingPage;
