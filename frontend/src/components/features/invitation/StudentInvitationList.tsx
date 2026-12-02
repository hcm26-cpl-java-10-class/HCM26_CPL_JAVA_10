import { interviewSessionApi, invitationApi } from "@/api";
import type { InvitationDTO } from "@/types";
import type { InterviewInvitationDTO } from "@/types/features/interview-session";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardTitle,
} from "@/components/ui/card";
import {
    studentInterviewInvitationsQueryKey,
    studentInvitationsQueryKey,
} from "@/hooks/usePendingInvitations";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Check,
    Clock3,
    KeyRound,
    Mail,
    RefreshCw,
    Video,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { ExamPasswordDialog } from "@/pages/student/components/ExamPasswordDialog";

function formatDate(value?: string | null) {
    return value
        ? new Date(value).toLocaleString()
        : "No limit";
}

function getStatus(invitation: InvitationDTO) {
    if (invitation.status === "ACCEPTED")
        return { label: "Accepted", variant: "default" as const };
    if (invitation.status === "PENDING")
        return { label: "Pending", variant: "secondary" as const };
    if (invitation.status === "SENT")
        return { label: "Sent", variant: "secondary" as const };
    if (invitation.status === "EXPIRED")
        return { label: "Expired", variant: "outline" as const };
    if (invitation.status === "REVOKED")
        return { label: "Revoked", variant: "destructive" as const };
    if (invitation.status === "REJECTED")
        return { label: "Rejected", variant: "outline" as const };
    if (invitation.status === "COMPLETED")
        return { label: "Completed", variant: "outline" as const };

    return {
        label: invitation.status ?? "Unknown",
        variant: "outline" as const,
    };
}

type ButtonGate = {
    label: string;
    disabled: boolean;
    waiting: boolean;
    closed: boolean;
    remainingMs: number;
};

function computeExamWindow(
    invitation: InvitationDTO,
    now: number,
): ButtonGate {
    const start = invitation.availableFrom
        ? new Date(invitation.availableFrom).getTime()
        : null;
    const end = invitation.expiresAt
        ? new Date(invitation.expiresAt).getTime()
        : null;

    if (start != null && now < start) {
        return {
            label: "Not yet available",
            disabled: true,
            waiting: true,
            closed: false,
            remainingMs: start - now,
        };
    }

    if (end != null && now >= end) {
        return {
            label: "Exam session closed",
            disabled: true,
            waiting: false,
            closed: true,
            remainingMs: 0,
        };
    }

    return {
        label: "Take Exam",
        disabled: false,
        waiting: false,
        closed: false,
        remainingMs: 0,
    };
}

function formatRemaining(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    if (days > 0)
        return `${days} days ${hours} hours ${minutes} minutes`;

    if (hours > 0)
        return `${hours} hours ${minutes} minutes ${seconds} seconds`;

    return `${minutes} minutes ${seconds} seconds`;
}

export default function StudentInvitationList() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const timer = window.setInterval(
            () => setNow(Date.now()),
            1000,
        );

        return () => window.clearInterval(timer);
    }, []);

    const [passwordPrompt, setPasswordPrompt] = useState<{
        examId: number;
        examTitle: string;
        taking: boolean;
    } | null>(null);
    const [activeFilter, setActiveFilter] = useState<
        "ALL" | "ASSESSMENTS" | "LIVE_INTERVIEWS"
    >("ALL");

    const invitationsQuery = useQuery({
        queryKey: studentInvitationsQueryKey,
        queryFn: invitationApi.getMyInvitations,
    });

    const interviewInvitationsQuery = useQuery<InterviewInvitationDTO[]>({
        queryKey: studentInterviewInvitationsQueryKey,
        queryFn: interviewSessionApi.listMyInvitations,
        retry: false,
    });

    const acceptInterviewMutation = useMutation({
        mutationFn: (invitationId: number) =>
            interviewSessionApi.acceptInvitation(invitationId),
        onSuccess: (updated) => {
            queryClient.setQueryData<InterviewInvitationDTO[]>(
                studentInterviewInvitationsQueryKey,
                (current) =>
                    current?.map((item) =>
                        item.id === updated.id ? updated : item,
                    ),
            );
            queryClient.invalidateQueries({
                queryKey: ["interview-sessions-student"],
            });
            toast.success("Live interview invitation accepted.");
        },
        onError: () =>
            toast.error("Unable to accept live interview invitation."),
    });

    const rejectInterviewMutation = useMutation({
        mutationFn: (invitationId: number) =>
            interviewSessionApi.rejectInvitation(invitationId),
        onSuccess: (updated) => {
            queryClient.setQueryData<InterviewInvitationDTO[]>(
                studentInterviewInvitationsQueryKey,
                (current) =>
                    current?.map((item) =>
                        item.id === updated.id ? updated : item,
                    ),
            );
            queryClient.invalidateQueries({
                queryKey: ["interview-sessions-student"],
            });
            toast.success("Live interview invitation rejected.");
        },
        onError: () =>
            toast.error("Unable to reject live interview invitation."),
    });

    const joinInterviewMutation = useMutation({
        mutationFn: (roomCode: string) =>
            interviewSessionApi.joinByCode({ roomCode }),
        onSuccess: (joined) => {
            toast.success("Joined live interview waiting room.");
            navigate(`/student/live-interviews/${joined.sessionId}`);
        },
        onError: () =>
            toast.error("Unable to join the live interview room right now."),
    });

    const acceptMutation = useMutation({
        mutationFn: invitationApi.accept,
        onSuccess: (updated: InvitationDTO) => {
            queryClient.setQueryData<InvitationDTO[]>(
                studentInvitationsQueryKey,
                (current) =>
                    current?.map((invitation) =>
                        invitation.id === updated.id
                            ? updated
                            : invitation,
                    ),
            );

            const gate = computeExamWindow(updated, Date.now());

            if (gate.disabled) {
                setNow(Date.now());

                toast.success(
                    gate.closed
                        ? "Invitation accepted, but the exam session has already closed."
                        : `Invitation accepted. The exam opens at ${formatDate(updated.availableFrom ?? null)}.`,
                );

                return;
            }

            toast.success("Invitation accepted.");

            if (updated.examHasPassword) {
                setPasswordPrompt({
                    examId: updated.examId,
                    examTitle: updated.examTitle ?? "",
                    taking: true,
                });
            } else {
                navigate(
                    `/student/exams/${updated.examId}/prepare`,
                    {
                        state: { returnTo: "/invitations" },
                    },
                );
            }
        },
        onError: () =>
            toast.error(
                "Unable to accept the invitation. Please reload the page to check its status.",
            ),
    });

    const invitations = useMemo(
        () => invitationsQuery.data ?? [],
        [invitationsQuery.data],
    );

    const sortedInvitations = useMemo(
        () =>
            [...invitations].sort((a, b) => {
                const dateA = new Date(a.createdAt ?? a.availableFrom ?? 0).getTime();
                const dateB = new Date(b.createdAt ?? b.availableFrom ?? 0).getTime();

                return dateB - dateA;
            }),
        [invitations],
    );

    const goTakeExam = (
        examId: number,
        examTitle: string | undefined,
        hasPassword?: boolean,
    ) => {
        if (hasPassword) {
            setPasswordPrompt({
                examId,
                examTitle: examTitle ?? "",
                taking: true,
            });
        } else {
            navigate(`/student/exams/${examId}/prepare`, {
                state: { returnTo: "/invitations" },
            });
        }
    };

    return (
        <MainLayout pathName={{ invitations: "Exam Invitations" }}>
            <section className="w-full max-w-none space-y-6">
                <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4 text-left">
                    <div className="text-left">
                        <div className="mb-2 flex items-center gap-2 text-cyan-600 dark:text-cyan-400">
                            <Mail className="size-5" />
                            <span className="text-sm font-medium">
                                Student Portal
                            </span>
                        </div>

                        <h1 className="text-2xl font-bold tracking-tight text-foreground">
                            Exam Invitations
                        </h1>

                        <p className="mt-2 text-sm text-muted-foreground">
                            Accept an invitation to access your exam.
                            Once accepted, you can start the exam
                            immediately or return to this page later.
                        </p>
                    </div>

                    {invitationsQuery.isError && (
                        <Button
                            variant="outline"
                            onClick={() =>
                                void invitationsQuery.refetch()
                            }
                        >
                            <RefreshCw className="size-4" />
                            Refresh
                        </Button>
                    )}
                </header>

                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            { id: "ALL", label: "All" },
                            { id: "ASSESSMENTS", label: "Assessments" },
                            { id: "LIVE_INTERVIEWS", label: "Live Interviews" },
                        ] as const
                    ).map((tab) => {
                        const isActive = activeFilter === tab.id;
                        return (
                            <Button
                                key={tab.id}
                                type="button"
                                size="sm"
                                variant={isActive ? "default" : "outline"}
                                className={
                                    isActive
                                        ? "bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
                                        : "border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                                }
                                onClick={() => setActiveFilter(tab.id)}
                            >
                                {tab.label}
                            </Button>
                        );
                    })}
                </div>

                {(activeFilter === "ALL" || activeFilter === "LIVE_INTERVIEWS") && (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
                                <Video className="size-4" />
                                Live Interview Invitations (
                                {(interviewInvitationsQuery.data ?? []).length})
                            </h2>
                        </div>

                        {interviewInvitationsQuery.isLoading ? (
                            <p className="py-4 text-left text-sm text-muted-foreground">
                                Loading live interview invitations...
                            </p>
                        ) : (interviewInvitationsQuery.data ?? []).length === 0 ? (
                            activeFilter === "LIVE_INTERVIEWS" ? (
                                <Card className="border-dashed text-left">
                                    <CardContent className="space-y-2 py-10">
                                        <Video className="size-8 text-muted-foreground" />
                                        <CardTitle className="text-foreground">
                                            No Live Interview Invitations
                                        </CardTitle>
                                        <CardDescription>
                                            Invitations to live interview rooms will appear here when a teacher invites you.
                                        </CardDescription>
                                    </CardContent>
                                </Card>
                            ) : null
                        ) : (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                                {(interviewInvitationsQuery.data ?? []).map((inv) => {
                                    const expired =
                                        inv.expiresAt != null &&
                                        new Date(inv.expiresAt).getTime() <= now;
                                    const isPending =
                                        inv.status === "PENDING" && !expired;
                                    const canJoin =
                                        inv.status === "ACCEPTED" &&
                                        Boolean(inv.roomCode) &&
                                        inv.sessionStatus !== "CANCELLED" &&
                                        inv.sessionStatus !== "COMPLETED";

                                    return (
                                        <article
                                            key={`interview-inv-${inv.id}`}
                                            className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-left"
                                        >
                                            <div className="space-y-2">
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                                                        <Video className="size-3" />
                                                        Live Interview
                                                    </span>
                                                    <span className="inline-flex items-center rounded border border-slate-300 dark:border-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                                        {inv.status}
                                                    </span>
                                                </div>

                                                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                                                    {inv.sessionTitle}
                                                </h3>
                                                <p className="text-xs text-slate-600 dark:text-slate-400">
                                                    Host: {inv.ownerName}
                                                </p>
                                                {inv.note && (
                                                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                                                        {inv.note}
                                                    </p>
                                                )}
                                                <div className="space-y-1 pt-1 text-xs text-slate-500 dark:text-slate-400">
                                                    <div>
                                                        Scheduled:{" "}
                                                        {formatDate(inv.scheduledStart)}
                                                    </div>
                                                    {inv.expiresAt && (
                                                        <div>
                                                            Expires:{" "}
                                                            {formatDate(inv.expiresAt)}
                                                        </div>
                                                    )}
                                                    {inv.roomCode && (
                                                        <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                                            Room Code: {inv.roomCode}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                                                {isPending && (
                                                    <>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                                                            disabled={
                                                                acceptInterviewMutation.isPending ||
                                                                rejectInterviewMutation.isPending
                                                            }
                                                            onClick={() =>
                                                                rejectInterviewMutation.mutate(
                                                                    inv.id,
                                                                )
                                                            }
                                                        >
                                                            Reject
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            className="bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
                                                            disabled={
                                                                acceptInterviewMutation.isPending ||
                                                                rejectInterviewMutation.isPending
                                                            }
                                                            onClick={() =>
                                                                acceptInterviewMutation.mutate(
                                                                    inv.id,
                                                                )
                                                            }
                                                        >
                                                            Accept
                                                        </Button>
                                                    </>
                                                )}
                                                {canJoin && inv.roomCode && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        className="bg-slate-900 text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
                                                        disabled={joinInterviewMutation.isPending}
                                                        onClick={() =>
                                                            joinInterviewMutation.mutate(
                                                                inv.roomCode!,
                                                            )
                                                        }
                                                    >
                                                        Join Live Interview
                                                    </Button>
                                                )}
                                            </footer>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {(activeFilter === "ALL" || activeFilter === "ASSESSMENTS") && (
                    <div className="space-y-3">
                        {activeFilter === "ALL" && (
                            <h2 className="text-base font-semibold text-foreground">
                                Assessment Invitations ({sortedInvitations.length})
                            </h2>
                        )}

                        {invitationsQuery.isError && (
                            <div
                                role="alert"
                                className="rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
                            >
                                Unable to load exam invitations.
                            </div>
                        )}

                        {invitationsQuery.isLoading ? (
                            <p className="py-8 text-left text-sm text-muted-foreground">
                                Loading invitations...
                            </p>
                        ) : sortedInvitations.length === 0 ? (
                            <Card className="border-dashed text-left">
                                <CardContent className="space-y-2 py-10">
                                    <Mail className="size-8 text-muted-foreground" />

                                    <CardTitle className="text-foreground">
                                        No Exam Invitations
                                    </CardTitle>

                                    <CardDescription>
                                        New invitations will appear here when
                                        your teacher creates them.
                                    </CardDescription>
                                </CardContent>
                            </Card>
                        ) : (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                                {sortedInvitations.map((invitation) => {
                                    const status = getStatus(invitation);

                                    const invitationExpired =
                                        invitation.expiresAt != null &&
                                        new Date(invitation.expiresAt).getTime() <= now;

                                    const isPending =
                                        invitation.status === "PENDING" ||
                                        invitation.status === "SENT";

                                    const canAccept =
                                        isPending && !invitationExpired;

                                    const canTake =
                                        invitation.status === "ACCEPTED";

                                    const windowGate =
                                        computeExamWindow(invitation, now);

                                    return (
                                        <article
                                            key={invitation.id}
                                            className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-left shadow-sm"
                                        >
                                            <header className="space-y-1 text-left">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h2 className="font-semibold text-foreground">
                                                        {invitation.examTitle}
                                                    </h2>

                                                    <Badge
                                                        variant={
                                                            invitationExpired
                                                                ? "outline"
                                                                : status.variant
                                                        }
                                                    >
                                                        {invitationExpired
                                                            ? "Invitation Expired"
                                                            : status.label}
                                                    </Badge>

                                                    {invitation.examHasPassword && (
                                                        <Badge
                                                            variant="outline"
                                                            className="gap-1"
                                                        >
                                                            <KeyRound className="size-3" />
                                                            Password Required
                                                        </Badge>
                                                    )}
                                                </div>

                                                {invitation.availableFrom ? (
                                                    <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                                                        🎯 Exam Session:{" "}
                                                        {formatDate(invitation.availableFrom)}
                                                        {" – "}
                                                        {formatDate(invitation.expiresAt)}
                                                    </p>
                                                ) : invitation.expiresAt ? (
                                                    <p className="text-xs text-muted-foreground">
                                                        ⏱ Deadline:{" "}
                                                        {formatDate(invitation.expiresAt)}
                                                    </p>
                                                ) : null}
                                            </header>

                                            <dl className="grid grid-cols-2 gap-y-2 text-xs text-muted-foreground">
                                                <dt className="flex items-center gap-1">
                                                    <Clock3 className="size-3" />
                                                    Duration
                                                </dt>

                                                <dd className="text-foreground">
                                                    {invitation.examDurationMinutes
                                                        ? `${invitation.examDurationMinutes} minutes`
                                                        : "—"}
                                                </dd>

                                                <dt>Opens At</dt>
                                                <dd className="text-foreground">
                                                    {formatDate(invitation.availableFrom ?? null)}
                                                </dd>

                                                <dt>Closes At</dt>
                                                <dd className="text-foreground">
                                                    {formatDate(invitation.expiresAt ?? null)}
                                                </dd>

                                                <dt>Maximum Attempts</dt>
                                                <dd className="text-foreground">
                                                    {invitation.examMaxAttempts ?? "—"}
                                                </dd>
                                            </dl>

                                            {invitation.note && (
                                                <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                                                    {invitation.note}
                                                </p>
                                            )}

                                            {canTake && windowGate.waiting && (
                                                <div
                                                    aria-live="polite"
                                                    className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300"
                                                >
                                                    <p className="font-medium">
                                                        Exam opens in{" "}
                                                        <span className="font-mono tabular-nums">
                                                            {formatRemaining(windowGate.remainingMs)}
                                                        </span>
                                                    </p>

                                                    <p className="mt-0.5 text-xs text-amber-700/90 dark:text-amber-300/90">
                                                        {invitation.examHasPassword
                                                            ? "The Take Exam button will become available automatically. You will then need to enter the exam password."
                                                            : "The Take Exam button will become available automatically when the exam opens. You do not need to refresh the page."}
                                                    </p>
                                                </div>
                                            )}

                                            <footer className="mt-auto flex flex-wrap gap-2">
                                                {canAccept ? (
                                                    <Button
                                                        onClick={() =>
                                                            acceptMutation.mutate(invitation.id!)
                                                        }
                                                        disabled={acceptMutation.isPending}
                                                    >
                                                        <Check className="size-4" />
                                                        Accept Invitation
                                                    </Button>
                                                ) : canTake ? (
                                                    invitation.invitationType === "INTERVIEW" ? (
                                                        <Button
                                                            onClick={() => navigate(`/student/exams/${invitation.examId}/interview`)}
                                                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                                        >
                                                            <Video className="mr-1.5 size-4" />
                                                            Join Live Interview
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            onClick={() =>
                                                                goTakeExam(
                                                                    invitation.examId,
                                                                    invitation.examTitle,
                                                                    invitation.examHasPassword,
                                                                )
                                                            }
                                                            disabled={windowGate.disabled}
                                                            title={
                                                                windowGate.waiting
                                                                    ? `Exam opens in ${formatRemaining(windowGate.remainingMs)}`
                                                                    : windowGate.disabled
                                                                        ? windowGate.label
                                                                        : undefined
                                                            }
                                                        >
                                                            {windowGate.label}
                                                        </Button>
                                                    )
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">
                                                        No available actions
                                                    </span>
                                                )}
                                            </footer>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </section>

            <ExamPasswordDialog
                open={passwordPrompt !== null}
                onOpenChange={(open) => {
                    if (!open) setPasswordPrompt(null);
                }}
                examId={passwordPrompt?.examId ?? null}
                examTitle={passwordPrompt?.examTitle ?? ""}
                onSuccess={(examId, password) => {
                    sessionStorage.setItem(
                        `exam_pass_${examId}`,
                        password,
                    );

                    setPasswordPrompt(null);

                    navigate(`/student/exams/${examId}/prepare`, {
                        state: { returnTo: "/invitations" },
                    });
                }}
            />
        </MainLayout>
    );
}