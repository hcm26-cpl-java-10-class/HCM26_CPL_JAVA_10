import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    Archive,
    ArrowRight,
    CalendarClock,
    CheckCircle2,
    KeyRound,
    LoaderCircle,
    Mail,
    RefreshCw,
    UserRound,
    Video,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { interviewSessionApi } from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { InterviewJoinResolveDTO } from "@/types/features/interview-session";
import { getErrorMessage } from "@/pages/management/exam/examConfig";
import {
    INVITATION_STATUS_LABEL,
    PARTICIPANT_STATUS_LABEL,
    SESSION_STATUS_META,
    extractRoomCodeInput,
    formatInterviewDateTime,
} from "@/pages/management/exam/interview/components/interviewSessionUtils";

export function StudentLiveInterviewContent() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [codeInput, setCodeInput] = useState("");
    const [resolvedRoom, setResolvedRoom] = useState<InterviewJoinResolveDTO | null>(null);
    const [resolveError, setResolveError] = useState<string | null>(null);
    const [viewTab, setViewTab] = useState<"ACTIVE" | "HISTORY">("ACTIVE");

    const sessionsQuery = useQuery({
        queryKey: ["interview-sessions-student"],
        queryFn: () => interviewSessionApi.listStudentSessions(),
        retry: false,
    });

    const myInvitationsQuery = useQuery({
        queryKey: ["student-interview-invitations"],
        queryFn: () => interviewSessionApi.listMyInvitations(),
        retry: false,
    });

    const invitationBySessionId = useMemo(() => {
        const map = new Map<number, number>();
        for (const inv of myInvitationsQuery.data ?? []) {
            if (inv.status === "PENDING") {
                map.set(inv.sessionId, inv.id);
            }
        }
        return map;
    }, [myInvitationsQuery.data]);

    const joinMutation = useMutation({
        mutationFn: (roomCode: string) => interviewSessionApi.joinByCode({ roomCode }),
        onSuccess: (joined) => {
            queryClient.invalidateQueries({ queryKey: ["interview-sessions-student"] });
            toast.success("Entered the interview waiting room.");
            navigate(`/student/interviews/${joined.sessionId}`);
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Unable to join this interview session."));
        },
    });

    const acceptMutation = useMutation({
        mutationFn: (invitationId: number) => interviewSessionApi.acceptInvitation(invitationId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["interview-sessions-student"] });
            queryClient.invalidateQueries({ queryKey: ["student-interview-invitations"] });
            queryClient.invalidateQueries({ queryKey: ["student-invitations"] });
            toast.success("Interview invitation accepted.");
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Unable to accept invitation."));
        },
    });

    const rejectMutation = useMutation({
        mutationFn: (invitationId: number) => interviewSessionApi.rejectInvitation(invitationId),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["interview-sessions-student"] });
            queryClient.invalidateQueries({ queryKey: ["student-interview-invitations"] });
            queryClient.invalidateQueries({ queryKey: ["student-invitations"] });
            toast.success("Interview invitation rejected.");
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Unable to reject invitation."));
        },
    });

    const resolveMutation = useMutation({
        mutationFn: async (rawCode: string) => {
            const extracted = extractRoomCodeInput(rawCode);
            if (!extracted) {
                throw new Error("Please enter an interview code or join link.");
            }
            return interviewSessionApi.resolveByCode(extracted);
        },
        onSuccess: (result) => {
            setResolvedRoom(result);
            setResolveError(null);
            if (!result.canJoin && result.denyMessage) {
                toast.warning(result.denyMessage);
            }
        },
        onError: (err) => {
            const msg = getErrorMessage(err, "Unable to verify interview code.");
            setResolvedRoom(null);
            setResolveError(msg);
            toast.error(msg);
        },
    });

    const handleJoinSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        resolveMutation.mutate(codeInput);
    };

    const sessions = sessionsQuery.data ?? [];
    const isHistorySession = (s: { archived?: boolean; status: string }) =>
        Boolean(s.archived) || s.status === "COMPLETED" || s.status === "CANCELLED";
    const activeSessions = useMemo(
        () => sessions.filter((s) => !isHistorySession(s)),
        [sessions],
    );
    const historySessions = useMemo(
        () => sessions.filter((s) => isHistorySession(s)),
        [sessions],
    );
    const visibleSessions = viewTab === "ACTIVE" ? activeSessions : historySessions;

    return (
        <div className="mx-auto max-w-6xl space-y-6">
            {/* Hero / Google-Meet-style Join by Code or Link */}
            <section className="grid gap-4 rounded-xl border bg-card p-6 lg:grid-cols-12 lg:items-center">
                <div className="space-y-2 lg:col-span-6">
                    <div className="inline-flex items-center gap-2 rounded-md border bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                        <Video className="size-3.5" />
                        Student Live Interviews
                    </div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                        Join a Live Interview
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        Enter the interview code or paste the invite link shared by your teacher, or select one of your invited sessions below.
                    </p>
                </div>

                <div className="lg:col-span-6">
                    <form onSubmit={handleJoinSubmit} className="flex flex-col gap-2 sm:flex-row">
                        <div className="relative flex-1">
                            <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                aria-label="Interview code or join link"
                                className="h-10 pl-9"
                                placeholder="Enter room code or paste join link..."
                                value={codeInput}
                                onChange={(e) => setCodeInput(e.target.value)}
                            />
                        </div>
                        <Button
                            type="submit"
                            className="h-10"
                            disabled={!codeInput.trim() || resolveMutation.isPending}
                        >
                            {resolveMutation.isPending ? (
                                <>
                                    <LoaderCircle className="mr-1.5 size-4 animate-spin" />
                                    Checking...
                                </>
                            ) : (
                                <>
                                    Check &amp; Join
                                    <ArrowRight className="ml-1.5 size-4" />
                                </>
                            )}
                        </Button>
                    </form>

                    {resolveError && (
                        <div
                            role="alert"
                            className="mt-3 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
                        >
                            <AlertCircle className="mt-0.5 size-4 shrink-0" />
                            <span>{resolveError}</span>
                        </div>
                    )}

                    {resolvedRoom && (
                        <div className="mt-3 rounded-lg border bg-muted/40 p-3.5 text-xs">
                            {resolvedRoom.canJoin ? (
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                                            <CheckCircle2 className="size-4" />
                                            Eligible to join: {resolvedRoom.title}
                                        </span>
                                        {resolvedRoom.sessionStatus && (
                                            <Badge variant="outline">
                                                {SESSION_STATUS_META[resolvedRoom.sessionStatus].label}
                                            </Badge>
                                        )}
                                    </div>
                                    <p className="text-muted-foreground">
                                        Interviewer: {resolvedRoom.ownerName || "Teacher"} · Scheduled:{" "}
                                        {formatInterviewDateTime(resolvedRoom.scheduledStart)}
                                    </p>
                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                        <span className="text-muted-foreground">
                                            Room access verified ({resolvedRoom.roomCode || extractRoomCodeInput(codeInput)}).
                                        </span>
                                        {resolvedRoom.isOwner && resolvedRoom.sessionId ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                onClick={() =>
                                                    navigate(
                                                        `/interviews/${resolvedRoom.sessionId}/room`,
                                                    )
                                                }
                                            >
                                                Open Teacher Room
                                                <ArrowRight className="ml-1.5 size-3.5" />
                                            </Button>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                disabled={joinMutation.isPending}
                                                onClick={() =>
                                                    joinMutation.mutate(
                                                        resolvedRoom.roomCode ||
                                                            extractRoomCodeInput(codeInput) ||
                                                            "",
                                                    )
                                                }
                                            >
                                                {joinMutation.isPending ? (
                                                    <>
                                                        <LoaderCircle className="mr-1.5 size-3.5 animate-spin" />
                                                        Joining...
                                                    </>
                                                ) : (
                                                    <>
                                                        Join Waiting Room
                                                        <ArrowRight className="ml-1.5 size-3.5" />
                                                    </>
                                                )}
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <div className="flex items-start gap-2 text-foreground">
                                        <AlertCircle className="mt-0.5 size-4 shrink-0" />
                                        <div>
                                            <p className="font-semibold">
                                                {resolvedRoom.title ? `${resolvedRoom.title} — ` : ""}
                                                Cannot join room
                                            </p>
                                            <p className="mt-0.5 text-muted-foreground">
                                                {resolvedRoom.denyMessage ?? "Access denied."}
                                            </p>
                                        </div>
                                    </div>
                                    {resolvedRoom.denyReason === "INVITATION_NOT_ACCEPTED" && (
                                        <div className="flex flex-wrap items-center gap-2">
                                            {resolvedRoom.sessionId &&
                                                invitationBySessionId.has(resolvedRoom.sessionId) && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        disabled={
                                                            acceptMutation.isPending ||
                                                            joinMutation.isPending
                                                        }
                                                        onClick={() => {
                                                            const invId =
                                                                invitationBySessionId.get(
                                                                    resolvedRoom.sessionId!,
                                                                );
                                                            if (!invId) return;
                                                            acceptMutation.mutate(invId, {
                                                                onSuccess: () => {
                                                                    joinMutation.mutate(
                                                                        resolvedRoom.roomCode ||
                                                                            extractRoomCodeInput(
                                                                                codeInput,
                                                                            ),
                                                                    );
                                                                },
                                                            });
                                                        }}
                                                    >
                                                        Accept &amp; Join Waiting Room
                                                        <ArrowRight className="ml-1.5 size-3.5" />
                                                    </Button>
                                                )}
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => navigate("/invitations")}
                                            >
                                                <Mail className="mr-1.5 size-3.5" />
                                                Go to My Invitations
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </section>

            {/* Student's Invited / Participating Interview Sessions */}
            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-2">
                        <div>
                            <h2 className="text-base font-semibold text-foreground">
                                My Live Interviews ({visibleSessions.length})
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Active interviews appear here; completed or cancelled ones are saved under History.
                            </p>
                        </div>
                        {sessions.length > 0 && (
                            <div className="inline-flex items-center gap-1 rounded-lg border bg-muted/40 p-1">
                                <button
                                    type="button"
                                    onClick={() => setViewTab("ACTIVE")}
                                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                                        viewTab === "ACTIVE"
                                            ? "bg-background text-foreground shadow-sm"
                                            : "text-muted-foreground hover:text-foreground"
                                    }`}
                                >
                                    Active ({activeSessions.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewTab("HISTORY")}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                                        viewTab === "HISTORY"
                                            ? "bg-background text-foreground shadow-sm"
                                            : "text-muted-foreground hover:text-foreground"
                                    }`}
                                >
                                    <Archive className="size-3.5" />
                                    History ({historySessions.length})
                                </button>
                            </div>
                        )}
                    </div>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void sessionsQuery.refetch()}
                        disabled={sessionsQuery.isFetching}
                    >
                        <RefreshCw className={`mr-1.5 size-3.5 ${sessionsQuery.isFetching ? "animate-spin" : ""}`} />
                        Refresh
                    </Button>
                </div>

                {sessionsQuery.isLoading ? (
                    <Card>
                        <CardContent className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
                            <LoaderCircle className="size-4 animate-spin" />
                            Loading your interviews...
                        </CardContent>
                    </Card>
                ) : sessionsQuery.isError ? (
                    <Card>
                        <CardContent className="space-y-3 py-8 text-center">
                            <p className="text-sm font-medium text-destructive">
                                {getErrorMessage(sessionsQuery.error, "Failed to load your live interviews.")}
                            </p>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => void sessionsQuery.refetch()}
                            >
                                Try again
                            </Button>
                        </CardContent>
                    </Card>
                ) : sessions.length === 0 ? (
                    <Card className="border-dashed">
                        <CardHeader>
                            <CardTitle className="text-base">No Live Interviews Yet</CardTitle>
                            <CardDescription>
                                When a teacher invites you to a live interview, it will appear here and in your Invitations page.
                            </CardDescription>
                        </CardHeader>
                    </Card>
                ) : visibleSessions.length === 0 ? (
                    <Card className="border-dashed">
                        <CardHeader>
                            <CardTitle className="text-base">
                                {viewTab === "ACTIVE" ? "No Active Interviews" : "No Past Interviews"}
                            </CardTitle>
                            <CardDescription>
                                {viewTab === "ACTIVE"
                                    ? `You have ${historySessions.length} completed or cancelled interview(s) stored in History.`
                                    : "Completed or cancelled interviews will appear here."}
                            </CardDescription>
                        </CardHeader>
                    </Card>
                ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                        {visibleSessions.map((session) => {
                            const statusMeta = SESSION_STATUS_META[session.status];
                            return (
                                <Card key={session.id} className="flex flex-col justify-between">
                                    <CardHeader className="space-y-2 pb-3">
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <CardTitle className="text-base">{session.title}</CardTitle>
                                            <span
                                                className={`rounded px-2 py-0.5 text-[11px] font-medium ${statusMeta.badgeClass}`}
                                            >
                                                {statusMeta.label}
                                            </span>
                                        </div>
                                        {session.description && (
                                            <CardDescription className="line-clamp-2">
                                                {session.description}
                                            </CardDescription>
                                        )}
                                    </CardHeader>

                                    <CardContent className="space-y-3 text-xs">
                                        <div className="grid gap-1.5 text-muted-foreground">
                                            <div className="flex items-center gap-1.5">
                                                <UserRound className="size-3.5" />
                                                <span>Interviewer: {session.ownerName || "Teacher"}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <CalendarClock className="size-3.5" />
                                                <span>
                                                    {formatInterviewDateTime(session.scheduledStart)}
                                                    {session.scheduledEnd
                                                        ? ` → ${formatInterviewDateTime(session.scheduledEnd)}`
                                                        : ""}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                                            {session.myInvitationStatus && (
                                                <Badge variant="outline">
                                                    Invitation: {INVITATION_STATUS_LABEL[session.myInvitationStatus]}
                                                </Badge>
                                            )}
                                            {session.myParticipantStatus && (
                                                <Badge variant="secondary">
                                                    Status: {PARTICIPANT_STATUS_LABEL[session.myParticipantStatus]}
                                                </Badge>
                                            )}
                                            {session.roomCode && (
                                                <span className="ml-auto font-mono text-xs font-semibold text-foreground">
                                                    Code: {session.roomCode}
                                                </span>
                                            )}
                                        </div>

                                        {(() => {
                                            const pendingInvId = invitationBySessionId.get(session.id);
                                            const isParticipating =
                                                session.myParticipantStatus === "WAITING" ||
                                                session.myParticipantStatus === "CALLED" ||
                                                session.myParticipantStatus === "IN_INTERVIEW";
                                            const canJoinWithCode =
                                                session.myInvitationStatus === "ACCEPTED" &&
                                                Boolean(session.roomCode) &&
                                                session.status !== "CANCELLED" &&
                                                session.status !== "COMPLETED";

                                            if (
                                                session.myInvitationStatus === "PENDING" &&
                                                pendingInvId
                                            ) {
                                                return (
                                                    <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-2.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={
                                                                acceptMutation.isPending ||
                                                                rejectMutation.isPending
                                                            }
                                                            onClick={() =>
                                                                rejectMutation.mutate(pendingInvId)
                                                            }
                                                        >
                                                            Reject
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            disabled={
                                                                acceptMutation.isPending ||
                                                                rejectMutation.isPending
                                                            }
                                                            onClick={() =>
                                                                acceptMutation.mutate(pendingInvId)
                                                            }
                                                        >
                                                            Accept
                                                        </Button>
                                                    </div>
                                                );
                                            }

                                            if (isParticipating) {
                                                return (
                                                    <div className="flex justify-end border-t pt-2.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            onClick={() =>
                                                                navigate(
                                                                    `/student/interviews/${session.id}`,
                                                                )
                                                            }
                                                        >
                                                            Enter Waiting Room
                                                            <ArrowRight className="ml-1.5 size-3.5" />
                                                        </Button>
                                                    </div>
                                                );
                                            }

                                            if (canJoinWithCode && session.roomCode) {
                                                return (
                                                    <div className="flex justify-end border-t pt-2.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            disabled={joinMutation.isPending}
                                                            onClick={() =>
                                                                joinMutation.mutate(session.roomCode!)
                                                            }
                                                        >
                                                            Join Room
                                                            <ArrowRight className="ml-1.5 size-3.5" />
                                                        </Button>
                                                    </div>
                                                );
                                            }

                                            return null;
                                        })()}
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
}

export default function StudentLiveInterviewLandingPage() {
    return (
        <MainLayout pathName={{ student: "Student", interviews: "Live Interviews" }}>
            <StudentLiveInterviewContent />
        </MainLayout>
    );
}
