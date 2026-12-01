import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowRight, CheckCircle2, Hash, User } from "lucide-react";
import { toast } from "sonner";
import { interviewSessionApi } from "@/api/features/interview-session.api";
import type { InterviewJoinResolveDTO } from "@/types/features/interview-session";

export const POST_LOGIN_REDIRECT_KEY = "post_login_redirect";
const SAFE_JOIN_CODE_REGEX = /^[A-Za-z0-9_-]{1,32}$/;

export function buildSafeInterviewJoinRedirect(code: string): string | null {
    const trimmed = code.trim();
    if (!SAFE_JOIN_CODE_REGEX.test(trimmed)) {
        return null;
    }
    return `/interviews/join?code=${trimmed}`;
}

export const StudentJoinInterviewPage: React.FC = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();
    const codeParam = (searchParams.get("code") ?? "").trim();
    const [manualCode, setManualCode] = useState(codeParam);

    const isAuthenticated = useSelector(
        (state: { auth?: { isAuthenticated?: boolean; accessToken?: string | null } }) =>
            Boolean(
                state.auth?.isAuthenticated ||
                    state.auth?.accessToken ||
                    localStorage.getItem("accessToken"),
            ),
    );

    useEffect(() => {
        setManualCode(codeParam);
    }, [codeParam]);

    useEffect(() => {
        if (!isAuthenticated) {
            const safeRedirect = buildSafeInterviewJoinRedirect(codeParam);
            if (safeRedirect) {
                sessionStorage.setItem(POST_LOGIN_REDIRECT_KEY, safeRedirect);
            }
            navigate("/login", { replace: true });
        }
    }, [isAuthenticated, codeParam, navigate]);

    const resolveQuery = useQuery<InterviewJoinResolveDTO>({
        queryKey: ["interview-resolve-code", codeParam],
        queryFn: () => interviewSessionApi.resolveByCode(codeParam),
        enabled: isAuthenticated && codeParam.length > 0,
        retry: false,
    });

    const joinMutation = useMutation({
        mutationFn: (roomCode: string) => interviewSessionApi.joinByCode({ roomCode }),
        onSuccess: (joined) => {
            toast.success("Joined the interview waiting room.");
            navigate(`/student/interviews/${joined.sessionId}`);
        },
        onError: () => {
            toast.error("Unable to join this interview session.");
        },
    });

    const handleLookupSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = manualCode.trim();
        if (!trimmed) {
            toast.error("Please enter an interview room code.");
            return;
        }
        setSearchParams({ code: trimmed });
    };

    if (!isAuthenticated) {
        return null;
    }

    const resolved = resolveQuery.data;

    return (
        <div className="max-w-2xl mx-auto p-6 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
                <div className="space-y-1">
                    <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                        Join Live Interview
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                        Verify your interview room code and enter the waiting room.
                    </p>
                </div>

                <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                        <Hash className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={manualCode}
                            onChange={(e) => setManualCode(e.target.value)}
                            placeholder="Enter room code (e.g. INT-1234)"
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
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-400">
                        Checking room code <span className="font-mono font-semibold">{codeParam}</span>...
                    </div>
                )}

                {codeParam && resolveQuery.isError && (
                    <div className="rounded-lg border border-slate-300 dark:border-slate-700 p-4 flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>Unable to verify this room code. Please check the code and try again.</span>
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

                        {resolved.canJoin ? (
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                                <span className="text-xs text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-4 h-4" />
                                    You are eligible to join this interview session.
                                </span>
                                <button
                                    type="button"
                                    onClick={() => joinMutation.mutate(codeParam)}
                                    disabled={joinMutation.isPending}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-sm font-medium disabled:opacity-50"
                                >
                                    {joinMutation.isPending ? "Joining..." : "Join Waiting Room"}
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            </div>
                        ) : (
                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
                                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                                <span>
                                    {resolved.denyMessage ||
                                        "You cannot join this interview session right now."}
                                </span>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

export default StudentJoinInterviewPage;
