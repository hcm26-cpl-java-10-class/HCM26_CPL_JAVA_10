import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    ArrowLeft,
    Camera,
    CameraOff,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    LoaderCircle,
    Mic,
    MicOff,
    PhoneCall,
    PhoneOff,
    Radio,
    RefreshCw,
    UserRound,
    Users,
    Video,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";

import { interviewSessionApi } from "@/api/features/interview-session.api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { useLiveInterviewRtc, type LiveInterviewRtcStatus } from "@/hooks/useLiveInterviewRtc";
import { usePermissions } from "@/hooks/usePermissions";
import type { InterviewParticipantStatus } from "@/types/features/interview-session";
import { STUDENT_ROLE, normalizeRole } from "@/utils/rbac.utils";
import { getErrorMessage } from "../examConfig";
import { SESSION_STATUS_META } from "./components/interviewSessionUtils";

const RTC_STATUS_LABEL: Record<LiveInterviewRtcStatus, string> = {
    off: "Idle",
    connecting: "Connecting...",
    waiting: "Waiting for student",
    live: "Live 1-1",
    error: "Connection denied",
};

const PARTICIPANT_BADGE: Record<InterviewParticipantStatus, string> = {
    WAITING: "bg-secondary text-secondary-foreground",
    CALLED: "bg-primary text-primary-foreground",
    IN_INTERVIEW: "bg-primary text-primary-foreground",
    COMPLETED: "bg-muted text-muted-foreground",
    SKIPPED: "bg-muted text-muted-foreground",
    CANCELLED: "bg-destructive/15 text-destructive",
};

function formatElapsed(seconds: number) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function TeacherInterviewRoomPage() {
    const { sessionId: rawSessionId = "" } = useParams<{ sessionId: string }>();
    const sessionId = Number(rawSessionId);
    const validSessionId = Number.isInteger(sessionId) && sessionId > 0;
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const { activeRole, hasPermission } = usePermissions();

    const isStudentPreview =
        normalizeRole(activeRole) === STUDENT_ROLE || !hasPermission("EXAM_UPDATE");

    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [copiedCode, setCopiedCode] = useState(false);
    const [confirmEndOpen, setConfirmEndOpen] = useState(false);

    const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
    const localVideoRef = useRef<HTMLVideoElement | null>(null);

    const roomQuery = useQuery({
        queryKey: ["live-interview-room-state", sessionId],
        queryFn: () => interviewSessionApi.getRoomState(sessionId),
        enabled: validSessionId && !isStudentPreview,
        retry: false,
        refetchInterval: (query) => {
            const st = query.state.data?.sessionStatus;
            if (st === "COMPLETED" || st === "CANCELLED") return false;
            return 3000;
        },
    });

    const room = roomQuery.data;
    const activeParticipant = room?.activeParticipant ?? null;
    const isSessionEnded =
        room?.sessionStatus === "COMPLETED" || room?.sessionStatus === "CANCELLED";
    const callEnabled = Boolean(
        !isStudentPreview &&
        room?.isOwner &&
        !isSessionEnded &&
        activeParticipant &&
        (activeParticipant.status === "CALLED" || activeParticipant.status === "IN_INTERVIEW"),
    );

    const rtc = useLiveInterviewRtc({
        sessionId: room?.sessionId,
        participantId: activeParticipant?.id,
        role: "TEACHER",
        enabled: callEnabled,
        initialCamEnabled: true,
        initialMicEnabled: true,
        onCallEnded: () => {
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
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
    }, [rtc.remoteStream, activeParticipant?.id]);

    useEffect(() => {
        const el = localVideoRef.current;
        if (!el) return;
        el.srcObject = rtc.localStream;
        if (rtc.localStream) void el.play().catch(() => undefined);
    }, [rtc.localStream, rtc.camEnabled, callEnabled]);

    useEffect(() => {
        if (!activeParticipant || !callEnabled) {
            setElapsedSeconds(0);
            return;
        }
        setElapsedSeconds(0);
        const timer = window.setInterval(() => {
            setElapsedSeconds((prev) => prev + 1);
        }, 1000);
        return () => window.clearInterval(timer);
    }, [activeParticipant?.id, callEnabled]);

    const callMutation = useMutation({
        mutationFn: (participantId: number) =>
            interviewSessionApi.callParticipant(sessionId, participantId),
        onSuccess: (called) => {
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
            toast.success(`Calling ${called.studentName}...`);
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to call candidate")),
    });

    const completeMutation = useMutation({
        mutationFn: (participantId: number) =>
            interviewSessionApi.completeParticipant(sessionId, participantId),
        onSuccess: (done) => {
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
            toast.success(`Completed 1-1 call with ${done.studentName}`);
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to complete candidate call")),
    });

    const endSessionMutation = useMutation({
        mutationFn: () => interviewSessionApi.endSession(sessionId),
        onSuccess: () => {
            setConfirmEndOpen(false);
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
            void queryClient.invalidateQueries({
                queryKey: ["interview-sessions-teaching"],
            });
            toast.success("Interview session ended");
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to end interview session")),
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

    const copyRoomCode = async () => {
        if (!room?.roomCode) return;
        try {
            await navigator.clipboard.writeText(room.roomCode);
            setCopiedCode(true);
            toast.success("Copied room code");
            window.setTimeout(() => setCopiedCode(false), 1800);
        } catch {
            toast.error("Unable to copy room code");
        }
    };

    if (isStudentPreview) {
        return (
            <MainLayout pathName={{ interviews: "Live Interviews", room: "Teacher Room" }}>
                <div className="mx-auto max-w-2xl py-8">
                    <Card>
                        <CardContent className="space-y-4 p-6 text-center">
                            <AlertCircle className="mx-auto size-8 text-muted-foreground" />
                            <h1 className="text-base font-semibold">Teacher Room Restricted</h1>
                            <p className="text-sm text-muted-foreground">
                                You are currently previewing as Student or lack management permission.
                            </p>
                            <Button type="button" variant="outline" onClick={() => navigate("/interviews")}>
                                Back to Live Interviews
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </MainLayout>
        );
    }

    if (!validSessionId) {
        return (
            <MainLayout pathName={{ interviews: "Live Interviews", room: "Teacher Room" }}>
                <div className="mx-auto max-w-2xl py-8">
                    <Card>
                        <CardContent className="space-y-4 p-6 text-center">
                            <p className="text-sm font-medium">Invalid interview session ID.</p>
                            <Button type="button" variant="outline" onClick={() => navigate("/interviews")}>
                                Back to Live Interviews
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </MainLayout>
        );
    }

    if (roomQuery.isLoading) {
        return (
            <MainLayout pathName={{ interviews: "Live Interviews", room: "Teacher Room" }}>
                <div className="mx-auto max-w-7xl py-12 text-center">
                    <LoaderCircle className="mx-auto size-6 animate-spin text-muted-foreground" />
                    <p className="mt-2 text-sm text-muted-foreground">Loading live interview room...</p>
                </div>
            </MainLayout>
        );
    }

    if (roomQuery.isError || !room) {
        return (
            <MainLayout pathName={{ interviews: "Live Interviews", room: "Teacher Room" }}>
                <div className="mx-auto max-w-2xl py-8">
                    <Card>
                        <CardContent className="space-y-4 p-6 text-center">
                            <AlertCircle className="mx-auto size-8 text-destructive" />
                            <p className="text-sm font-medium">
                                {getErrorMessage(roomQuery.error, "Unable to load live interview room.")}
                            </p>
                            <div className="flex justify-center gap-2">
                                <Button type="button" variant="outline" onClick={() => navigate("/interviews")}>
                                    Back
                                </Button>
                                <Button type="button" onClick={() => void roomQuery.refetch()}>
                                    Retry
                                </Button>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </MainLayout>
        );
    }

    const sessionMeta = SESSION_STATUS_META[room.sessionStatus];
    const participants = room.participants ?? [];
    const hasActiveCandidate = Boolean(activeParticipant);

    return (
        <MainLayout pathName={{ interviews: "Live Interviews", room: room.title }}>
            <div className="mx-auto max-w-7xl space-y-4">
                {/* Top Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => navigate("/interviews")}
                        >
                            <ArrowLeft className="mr-1.5 size-3.5" />
                            Back
                        </Button>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="truncate text-base font-semibold">{room.title}</h1>
                                <span
                                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${sessionMeta.badgeClass}`}
                                >
                                    {sessionMeta.label}
                                </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                {room.roomCode && (
                                    <button
                                        type="button"
                                        onClick={() => void copyRoomCode()}
                                        className="inline-flex items-center gap-1 hover:text-foreground"
                                    >
                                        Room Code: <span className="font-mono font-semibold text-foreground">{room.roomCode}</span>
                                        {copiedCode ? <Check className="size-3" /> : <Copy className="size-3" />}
                                    </button>
                                )}
                                <span>•</span>
                                <span>Mode: 1-on-1 Strict</span>
                                {callEnabled && (
                                    <>
                                        <span>•</span>
                                        <span className="inline-flex items-center gap-1">
                                            <Clock className="size-3" />
                                            {formatElapsed(elapsedSeconds)}
                                        </span>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void roomQuery.refetch()}
                            disabled={roomQuery.isFetching}
                        >
                            <RefreshCw className={`mr-1.5 size-3.5 ${roomQuery.isFetching ? "animate-spin" : ""}`} />
                            Refresh
                        </Button>
                        {!isSessionEnded && (
                            <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                onClick={() => setConfirmEndOpen(true)}
                                disabled={endSessionMutation.isPending}
                            >
                                <PhoneOff className="mr-1.5 size-3.5" />
                                End Session
                            </Button>
                        )}
                    </div>
                </div>

                {/* Main Grid: Video Stage + Participants Queue */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    {/* Left: 1-1 Video Stage */}
                    <section className="space-y-4 lg:col-span-8">
                        <div className="overflow-hidden rounded-xl border bg-slate-950 text-white">
                            <div className="relative aspect-video w-full">
                                <video
                                    ref={remoteVideoRef}
                                    autoPlay
                                    playsInline
                                    className="h-full w-full object-cover"
                                />

                                {(!callEnabled || !hasRemoteVideo) && (
                                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/85 p-6 text-center">
                                        <Video className="size-9 text-slate-400" />
                                        <p className="text-sm font-semibold text-slate-100">
                                            {isSessionEnded
                                                ? `Session ${room.sessionStatus.toLowerCase()}`
                                                : activeParticipant
                                                    ? `${activeParticipant.studentName} — ${
                                                          rtc.status === "live"
                                                              ? "Candidate Camera Off"
                                                              : activeParticipant.status === "CALLED"
                                                                ? "Ringing candidate..."
                                                                : RTC_STATUS_LABEL[rtc.status]
                                                      }`
                                                    : "No active 1-1 call"}
                                        </p>
                                        <p className="max-w-md text-xs text-slate-400">
                                            {isSessionEnded
                                                ? "This interview session is closed."
                                                : activeParticipant
                                                    ? "Waiting for candidate video/audio stream to connect over WebRTC."
                                                    : "Select a waiting candidate from the Participants Queue and click Call to start a 1-1 interview."}
                                        </p>
                                    </div>
                                )}

                                <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center gap-1.5 rounded bg-black/65 px-2.5 py-1 text-[11px] font-medium">
                                        <Radio className="size-3" />
                                        {callEnabled ? RTC_STATUS_LABEL[rtc.status] : "Idle"}
                                    </span>
                                    {rtc.status === "live" && !rtc.remoteMediaState.micEnabled && (
                                        <span className="inline-flex items-center gap-1 rounded bg-black/65 px-2 py-1 text-[11px]">
                                            <MicOff className="size-3" />
                                            Candidate Muted
                                        </span>
                                    )}
                                </div>

                                {/* Teacher Self PiP */}
                                <div className="absolute bottom-3 right-3 h-28 w-44 overflow-hidden rounded-lg border border-white/20 bg-slate-900 shadow-lg">
                                    {callEnabled && rtc.camEnabled && rtc.localStream ? (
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
                                            <span>{callEnabled ? "Host Cam Off" : "Camera Standby"}</span>
                                        </div>
                                    )}
                                    <span className="absolute left-1.5 top-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px]">
                                        You (Host)
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900 px-4 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={rtc.camEnabled ? "default" : "secondary"}
                                        disabled={!callEnabled}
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
                                        disabled={!callEnabled}
                                        onClick={rtc.toggleMic}
                                    >
                                        {rtc.micEnabled ? (
                                            <Mic className="mr-1.5 size-3.5" />
                                        ) : (
                                            <MicOff className="mr-1.5 size-3.5" />
                                        )}
                                        {rtc.micEnabled ? "Mic On" : "Muted"}
                                    </Button>
                                    {callEnabled && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="border-white/20 bg-transparent text-white hover:bg-white/10"
                                            onClick={rtc.reconnect}
                                        >
                                            <RefreshCw className="mr-1.5 size-3.5" />
                                            Reconnect
                                        </Button>
                                    )}
                                </div>

                                {activeParticipant && !isSessionEnded && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={completeMutation.isPending}
                                        onClick={() => completeMutation.mutate(activeParticipant.id)}
                                    >
                                        <CheckCircle2 className="mr-1.5 size-3.5" />
                                        {completeMutation.isPending
                                            ? "Finishing..."
                                            : "End Call & Complete Candidate"}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </section>

                    {/* Right: Participants Queue */}
                    <aside className="lg:col-span-4">
                        <Card>
                            <CardHeader className="border-b pb-3">
                                <div className="flex items-center justify-between gap-2">
                                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                        <Users className="size-4 text-muted-foreground" />
                                        Participants Queue
                                    </CardTitle>
                                    <Badge variant="secondary">{participants.length} joined</Badge>
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    Strict 1-1 mode: finish the active candidate before calling the next.
                                </p>
                            </CardHeader>
                            <CardContent className="space-y-2.5 pt-4">
                                {participants.length === 0 ? (
                                    <div className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                                        <UserRound className="mx-auto mb-2 size-6 opacity-60" />
                                        No candidates have joined the waiting room yet.
                                    </div>
                                ) : (
                                    participants.map((p) => {
                                        const isCurrent =
                                            p.status === "CALLED" || p.status === "IN_INTERVIEW";
                                        const canCall =
                                            !isSessionEnded &&
                                            (p.status === "WAITING" || p.status === "SKIPPED");

                                        return (
                                            <div
                                                key={p.id}
                                                className={`flex items-center justify-between gap-2 rounded-lg border p-3 ${
                                                    isCurrent ? "border-primary bg-primary/5" : ""
                                                }`}
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="truncate text-xs font-semibold">
                                                            #{p.queueOrder} {p.studentName}
                                                        </span>
                                                        <span
                                                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${PARTICIPANT_BADGE[p.status]}`}
                                                        >
                                                            {p.status}
                                                        </span>
                                                    </div>
                                                    {p.studentEmail && (
                                                        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                                            {p.studentEmail}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="shrink-0">
                                                    {canCall && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            className="h-7 px-2.5 text-xs"
                                                            disabled={
                                                                hasActiveCandidate ||
                                                                callMutation.isPending
                                                            }
                                                            title={
                                                                hasActiveCandidate
                                                                    ? "Finish the active 1-1 candidate call first"
                                                                    : "Call candidate into 1-1 interview"
                                                            }
                                                            onClick={() => callMutation.mutate(p.id)}
                                                        >
                                                            <PhoneCall className="mr-1 size-3" />
                                                            Call
                                                        </Button>
                                                    )}
                                                    {isCurrent && !isSessionEnded && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 px-2.5 text-xs"
                                                            disabled={completeMutation.isPending}
                                                            onClick={() => completeMutation.mutate(p.id)}
                                                        >
                                                            Finish
                                                        </Button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </CardContent>
                        </Card>
                    </aside>
                </div>
            </div>

            <Dialog open={confirmEndOpen} onOpenChange={setConfirmEndOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>End Live Interview Session?</DialogTitle>
                        <DialogDescription>
                            Ending <strong>{room.title}</strong> will close any active 1-1 WebRTC call and mark this session as completed.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={endSessionMutation.isPending}
                            onClick={() => setConfirmEndOpen(false)}
                        >
                            Keep Open
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={endSessionMutation.isPending}
                            onClick={() => endSessionMutation.mutate()}
                        >
                            {endSessionMutation.isPending ? "Ending..." : "Confirm End Session"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </MainLayout>
    );
}
