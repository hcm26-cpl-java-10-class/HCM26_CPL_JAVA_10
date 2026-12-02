import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Hash,
    LoaderCircle,
    Mail,
    User,
    Video,
} from "lucide-react";
import { toast } from "sonner";
import { interviewSessionApi } from "@/api/features/interview-session.api";
import { getErrorMessage } from "@/pages/management/exam/examConfig";
import { extractRoomCodeInput } from "@/pages/management/exam/interview/components/interviewSessionUtils";
import type { InterviewJoinResolveDTO } from "@/types/features/interview-session";

export const POST_LOGIN_REDIRECT_KEY = "post_login_redirect";
const SAFE_JOIN_CODE_REGEX = /^[A-Za-z0-9_-]{1,32}$/;

export function buildSafeInterviewJoinRedirect(code: string): string | null {
    const trimmed = extractRoomCodeInput(code);
    if (!SAFE_JOIN_CODE_REGEX.test(trimmed)) {
        return null;
    }
    return `/interviews/join?code=${trimmed}`;
}

export const StudentJoinInterviewPage: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const rawCodeParam = (searchParams.get("code") ?? "").trim();
    const codeParam = extractRoomCodeInput(rawCodeParam);
    const [manualCode, setManualCode] = useState(rawCodeParam);
    const autoHandledKeyRef = useRef<string | null>(null);

    const isAuthenticated = useSelector(
        (state: {
            auth?: {
                isAuthenticated?: boolean;
                token?: string | null;
                accessToken?: string | null;
            };
        }) =>
            Boolean(
                state.auth?.isAuthenticated ||
                state.auth?.token ||
                state.auth?.accessToken ||
                localStorage.getItem("accessToken"),
            ),
    );

    useEffect(() => {
        setManualCode(codeParam || rawCodeParam);
    }, [codeParam, rawCodeParam]);

    useEffect(() => {
        if (!isAuthenticated) {
            const safeRedirect = buildSafeInterviewJoinRedirect(rawCodeParam);
            if (safeRedirect) {
                sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, safeRedirect);
            }
            navigate("/login", { replace: true });
        }
    }, [isAuthenticated, rawCodeParam, navigate]);

    const resolveQuery = useQuery<InterviewJoinResolveDTO>({
        queryKey: ["interview-resolve-code", codeParam],
        queryFn: () => interviewSessionApi.resolveByCode(codeParam),
        enabled: isAuthenticated && codeParam.length > 0,
        retry: false,
    });

    const resolved = resolveQuery.data;

    const myInvitationsQuery = useQuery({
        queryKey: ["student-interview-invitations"],
        queryFn: () => interviewSessionApi.listMyInvitations(),
        enabled:
            isAuthenticated &&
            resolved?.denyReason === "INVITATION_NOT_ACCEPTED" &&
            typeof interviewSessionApi.listMyInvitations === "function",
        retry: false,
    });

    const pendingInvitationId = useMemo(() => {
        if (!resolved?.sessionId || !myInvitationsQuery.data) return null;
        return (
            myInvitationsQuery.data.find(
                (inv) =>
                    inv.sessionId === resolved.sessionId &&
                    inv.status === "PENDING",
            )?.id ?? null
        );
    }, [resolved?.sessionId, myInvitationsQuery.data]);

    const joinMutation = useMutation({
        mutationFn: (roomCode: string) => interviewSessionApi.joinByCode({ roomCode }),
        onSuccess: (joined) => {
            void queryClient.invalidateQueries({ queryKey: ["interview-sessions-student"] });
            toast.success("Joined the interview waiting room.");
            navigate(`/student/live-interviews/${joined.sessionId}`, { replace: true });
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Unable to join this interview session."));
        },
    });

    const acceptAndJoinMutation = useMutation({
        mutationFn: async ({
            invitationId,
            roomCode,
        }: {
            invitationId: number;
            roomCode: string;
        }) => {
            await interviewSessionApi.acceptInvitation(invitationId);
            return interviewSessionApi.joinByCode({ roomCode });
        },
        onSuccess: (joined) => {
            void queryClient.invalidateQueries({ queryKey: ["interview-sessions-student"] });
            void queryClient.invalidateQueries({ queryKey: ["student-interview-invitations"] });
            void queryClient.invalidateQueries({ queryKey: ["student-invitations"] });
            toast.success("Accepted invitation and entered waiting room.");
            navigate(`/student/live-interviews/${joined.sessionId}`, { replace: true });
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Unable to accept invitation and join."));
        },
    });

    // Auto-enter straight into Teacher Room or Student Waiting Room when opening a valid join link.
    useEffect(() => {
        if (!isAuthenticated || !resolved || !codeParam) return;
        const attemptKey = `${codeParam}:${resolved.sessionId}:${resolved.isOwner}:${resolved.canJoin}`;
        if (autoHandledKeyRef.current === attemptKey) return;

        if (resolved.isOwner && resolved.sessionId) {
            autoHandledKeyRef.current = attemptKey;
            navigate(`/interviews/${resolved.sessionId}/room`, { replace: true });
            return;
        }

        if (resolved.canJoin && !resolved.isOwner) {
            autoHandledKeyRef.current = attemptKey;
            joinMutation.mutate(resolved.roomCode || codeParam);
        }
    }, [isAuthenticated, resolved, codeParam, navigate, joinMutation]);

    const handleLookupSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const extracted = extractRoomCodeInput(manualCode);
        if (!extracted) {
            toast.error("Please enter an interview room code or join link.");
            return;
        }
        autoHandledKeyRef.current = null;
        setSearchParams({ code: extracted });
    };

    if (!isAuthenticated) {
        return null;
    }

    return (
        <div className="max-w-2xl mx-auto p-6 space-y-6">
            <div className="flex items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => navigate(resolved?.isOwner ? "/live-interviews" : "/student/interviews")}
                    className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Live Interviews
                </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div className="space-y-1">
                    <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                        Join Live Interview
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        Enter a room code or paste an invite link to open your live interview room.
                    </p>
                </div>

                <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                        <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={manualCode}
                            onChange={(e) => setManualCode(e.target.value)}
                            placeholder="Enter room code or paste join link..."
                            aria-label="Interview room code"
                            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                        />
                    </div>
                    <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium"
                    >
                        Check Code
                    </button>
                </form>

                {codeParam && resolveQuery.isLoading && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                        <LoaderCircle className="w-4 h-4 animate-spin" />
                        Checking room code <span className="font-mono font-semibold">{codeParam}</span>...
                    </div>
                )}

                {codeParam && resolveQuery.isError && (
                    <div className="rounded-lg border border-slate-300 dark:border-slate-700 p-4 flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>
                            {getErrorMessage(
                                resolveQuery.error,
                                "Unable to verify this room code. Please check the code and try again.",
                            )}
                        </span>
                    </div>
                )}

                {resolved && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                                    {resolved.title || "Interview Session"}
                                </h2>
                                {resolved.ownerName && (
                                    <p className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                                        <User className="w-3.5 h-3.5" />
                                        Host: {resolved.ownerName}
                                    </p>
                                )}
                            </div>
                            {resolved.sessionStatus && (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                                    {resolved.sessionStatus}
                                </span>
                            )}
                        </div>

                        {resolved.isOwner && resolved.sessionId ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                                <span className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                    <Video className="w-4 h-4" />
                                    You are the host of this interview session.
                                </span>
                                <button
                                    type="button"
                                    onClick={() => navigate(`/interviews/${resolved.sessionId}/room`)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium"
                                >
                                    Open Teacher Room
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            </div>
                        ) : resolved.canJoin ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                                <span className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-4 h-4" />
                                    {joinMutation.isPending
                                        ? "Entering the waiting room..."
                                        : "You are eligible to join this interview session."}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => joinMutation.mutate(resolved.roomCode || codeParam)}
                                    disabled={joinMutation.isPending}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium disabled:opacity-50"
                                >
                                    {joinMutation.isPending ? "Joining..." : "Join Waiting Room"}
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            </div>
                        ) : (
                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                                <div className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                                    <div>
                                        <p>
                                            {resolved.denyMessage ||
                                                "You cannot join this interview session right now."}
                                        </p>
                                        {resolved.denyReason === "INVITATION_REQUIRED" && (
                                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                                This interview requires an invitation sent to your account email before the link can be used. Ask the teacher to invite you or select your course/class.
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    {resolved.denyReason === "INVITATION_NOT_ACCEPTED" &&
                                        pendingInvitationId && (
                                            <button
                                                type="button"
                                                disabled={acceptAndJoinMutation.isPending}
                                                onClick={() =>
                                                    acceptAndJoinMutation.mutate({
                                                        invitationId: pendingInvitationId,
                                                        roomCode: resolved.roomCode || codeParam,
                                                    })
                                                }
                                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium disabled:opacity-50"
                                            >
                                                {acceptAndJoinMutation.isPending
                                                    ? "Accepting & Joining..."
                                                    : "Accept Invitation & Join"}
                                                <ArrowRight className="w-4 h-4" />
                                            </button>
                                        )}

                                    {(resolved.denyReason === "INVITATION_NOT_ACCEPTED" ||
                                        resolved.denyReason === "INVITATION_REQUIRED") && (
                                            <button
                                                type="button"
                                                onClick={() => navigate("/invitations")}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                            >
                                                <Mail className="w-4 h-4" />
                                                Go to My Invitations
                                            </button>
                                        )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default StudentJoinInterviewPage;