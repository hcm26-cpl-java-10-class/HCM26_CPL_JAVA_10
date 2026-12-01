import React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    ArrowLeft,
    Clock,
    Hash,
    LogOut,
    MessageSquare,
    RefreshCw,
    User,
    Users,
} from "lucide-react";
import { toast } from "sonner";
import { interviewSessionApi } from "@/api/features/interview-session.api";
import type { InterviewJoinResponseDTO } from "@/types/features/interview-session";

export const StudentInterviewWaitingPage: React.FC = () => {
    const { sessionId } = useParams<{ sessionId: string }>();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const numericSessionId = Number(sessionId);
    const isValidSessionId = Number.isInteger(numericSessionId) && numericSessionId > 0;

    const participationQuery = useQuery<InterviewJoinResponseDTO>({
        queryKey: ["student-interview-participation", numericSessionId],
        queryFn: () => interviewSessionApi.getMyParticipation(numericSessionId),
        enabled: isValidSessionId,
        retry: false,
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

    const data = participationQuery.data;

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
