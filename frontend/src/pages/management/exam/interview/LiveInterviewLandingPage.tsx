import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
    AlertCircle,
    Ban,
    CalendarClock,
    Check,
    Copy,
    KeyRound,
    LoaderCircle,
    Mail,
    Plus,
    RefreshCw,
    Search,
    Users,
    Video,
} from "lucide-react";
import { toast } from "sonner";

import { interviewSessionApi } from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/usePermissions";
import type {
    InterviewJoinResolveDTO,
    InterviewSessionStatus,
    InterviewSessionSummaryDTO,
} from "@/types/features/interview-session";
import { StudentLiveInterviewContent } from "@/pages/student/StudentLiveInterviewLandingPage";
import { STUDENT_ROLE, normalizeRole } from "@/utils/rbac.utils";
import { getErrorMessage } from "../examConfig";
import { CreateInterviewModal } from "./components/CreateInterviewModal";
import { InterviewInviteModal } from "./components/InterviewInviteModal";
import {
    SESSION_STATUS_META,
    buildAbsoluteJoinUrl,
    extractRoomCodeInput,
    formatInterviewDateTime,
} from "./components/interviewSessionUtils";

export default function LiveInterviewLandingPage() {
    const queryClient = useQueryClient();
    const navigate = useNavigate();
    const { activeRole, hasPermission } = usePermissions();

    // Respect Role Switch Preview: if previewing Student or missing management permission, show Student view only.
    const isStudentView =
        normalizeRole(activeRole) === STUDENT_ROLE || !hasPermission("EXAM_UPDATE");

    const [createOpen, setCreateOpen] = useState(false);
    const [searchText, setSearchText] = useState("");
    const [statusFilter, setStatusFilter] = useState<"ALL" | InterviewSessionStatus>("ALL");
    const [joinInput, setJoinInput] = useState("");
    const [resolvedPreview, setResolvedPreview] = useState<InterviewJoinResolveDTO | null>(null);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [sessionToCancel, setSessionToCancel] = useState<InterviewSessionSummaryDTO | null>(null);
    const [inviteTarget, setInviteTarget] = useState<{ id: number; title: string } | null>(null);

    const teachingQuery = useQuery({
        queryKey: ["interview-sessions-teaching"],
        queryFn: () => interviewSessionApi.listTeachingSessions(),
        enabled: !isStudentView,
        retry: false,
    });

    const resolveMutation = useMutation({
        mutationFn: async (raw: string) => {
            const code = extractRoomCodeInput(raw);
            if (!code) {
                throw new Error("Please enter an interview code or join link.");
            }
            return interviewSessionApi.resolveByCode(code);
        },
        onSuccess: (res) => {
            setResolvedPreview(res);
            if (!res.canJoin && res.denyMessage) {
                toast.warning(res.denyMessage);
            }
        },
        onError: (err) => {
            setResolvedPreview(null);
            toast.error(getErrorMessage(err, "Unable to resolve interview code."));
        },
    });

    const cancelMutation = useMutation({
        mutationFn: (sessionId: number) => interviewSessionApi.cancelSession(sessionId),
        onSuccess: () => {
            setSessionToCancel(null);
            void queryClient.invalidateQueries({ queryKey: ["interview-sessions-teaching"] });
            toast.success("Interview session cancelled");
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Failed to cancel interview session."));
        },
    });

    const sessions = teachingQuery.data ?? [];

    const filteredSessions = useMemo(() => {
        const keyword = searchText.trim().toLowerCase();
        return sessions.filter((s) => {
            if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
            if (!keyword) return true;
            return (
                s.title.toLowerCase().includes(keyword) ||
                (s.roomCode ?? "").toLowerCase().includes(keyword) ||
                (s.description ?? "").toLowerCase().includes(keyword)
            );
        });
    }, [sessions, searchText, statusFilter]);

    const copyValue = async (value: string, key: string, label: string) => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedKey(key);
            toast.success(`Copied ${label}`);
            window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
        } catch {
            toast.error("Unable to copy to clipboard");
        }
    };

    if (isStudentView) {
        return (
            <MainLayout pathName={{ interviews: "Live Interviews" }}>
                <StudentLiveInterviewContent />
            </MainLayout>
        );
    }

    return (
        <MainLayout pathName={{ interviews: "Live Interviews" }}>
            <div className="mx-auto max-w-7xl space-y-6">
                {/* Google-Meet-style Hero Strip */}
                <section className="grid gap-6 rounded-xl border bg-card p-6 lg:grid-cols-12 lg:items-center">
                    <div className="space-y-3 lg:col-span-6">
                        <div className="inline-flex items-center gap-2 rounded-md border bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
                            <Video className="size-3.5" />
                            Live Interview Studio
                        </div>
                        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                            Host 1-on-1 Live Student Interviews
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            Create an independent interview session, snapshot questions from the Question Bank or write your own, and share the generated room code or join link.
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                            <Button type="button" size="lg" onClick={() => setCreateOpen(true)}>
                                <Plus className="mr-2 size-4" />
                                Create New Interview
                            </Button>
                        </div>
                    </div>

                    <div className="rounded-lg border bg-muted/30 p-4 lg:col-span-6">
                        <h2 className="text-sm font-semibold text-foreground">
                            Check or Join by Code / Link
                        </h2>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Verify an existing interview room code or paste a session link.
                        </p>
                        <form
                            className="mt-3 flex flex-col gap-2 sm:flex-row"
                            onSubmit={(e) => {
                                e.preventDefault();
                                resolveMutation.mutate(joinInput);
                            }}
                        >
                            <div className="relative flex-1">
                                <KeyRound className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    aria-label="Room code or join link"
                                    className="pl-9"
                                    placeholder="Enter room code or link..."
                                    value={joinInput}
                                    onChange={(e) => setJoinInput(e.target.value)}
                                />
                            </div>
                            <Button
                                type="submit"
                                variant="outline"
                                disabled={!joinInput.trim() || resolveMutation.isPending}
                            >
                                {resolveMutation.isPending ? "Checking..." : "Check Room"}
                            </Button>
                        </form>

                        {resolvedPreview && (
                            <div className="mt-3 rounded-md border bg-background p-3 text-xs">
                                {resolvedPreview.canJoin ? (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2 font-medium text-foreground">
                                            <span>{resolvedPreview.title}</span>
                                            {resolvedPreview.sessionStatus && (
                                                <Badge variant="outline">
                                                    {SESSION_STATUS_META[resolvedPreview.sessionStatus].label}
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <p className="text-muted-foreground">
                                                Code:{" "}
                                                <span className="font-mono font-semibold text-foreground">
                                                    {resolvedPreview.roomCode}
                                                </span>{" "}
                                                · Host: {resolvedPreview.ownerName}
                                            </p>
                                            {resolvedPreview.isOwner && resolvedPreview.sessionId && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    className="h-7 text-xs"
                                                    onClick={() =>
                                                        navigate(
                                                            `/interviews/${resolvedPreview.sessionId}/room`,
                                                        )
                                                    }
                                                >
                                                    <Video className="mr-1 size-3.5" />
                                                    Open Live Room
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-start gap-2 text-muted-foreground">
                                        <AlertCircle className="mt-0.5 size-4 shrink-0 text-foreground" />
                                        <span>{resolvedPreview.denyMessage ?? "Room unavailable."}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </section>

                {/* Teacher's Created Interviews */}
                <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-base font-semibold text-foreground">
                                My Interviews ({filteredSessions.length})
                            </h2>
                            <p className="text-xs text-muted-foreground">
                                Manage scheduled and open live interview sessions you created.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="relative w-56">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    className="h-9 pl-8 text-xs"
                                    placeholder="Search title or room code..."
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                />
                            </div>
                            <select
                                aria-label="Filter by interview status"
                                className="h-9 rounded-md border border-input bg-background px-2.5 text-xs outline-none"
                                value={statusFilter}
                                onChange={(e) =>
                                    setStatusFilter(e.target.value as "ALL" | InterviewSessionStatus)
                                }
                            >
                                <option value="ALL">All statuses</option>
                                <option value="WAITING">Open / Waiting</option>
                                <option value="SCHEDULED">Scheduled</option>
                                <option value="IN_PROGRESS">In Progress</option>
                                <option value="DRAFT">Draft</option>
                                <option value="COMPLETED">Completed</option>
                                <option value="CANCELLED">Cancelled</option>
                            </select>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => void teachingQuery.refetch()}
                                disabled={teachingQuery.isFetching}
                            >
                                <RefreshCw className={`mr-1.5 size-3.5 ${teachingQuery.isFetching ? "animate-spin" : ""}`} />
                                Refresh
                            </Button>
                        </div>
                    </div>

                    {teachingQuery.isLoading ? (
                        <Card>
                            <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                                <LoaderCircle className="size-4 animate-spin" />
                                Loading interviews...
                            </CardContent>
                        </Card>
                    ) : teachingQuery.isError ? (
                        <Card>
                            <CardContent className="space-y-3 py-8 text-center">
                                <p className="text-sm font-medium text-destructive">
                                    {getErrorMessage(teachingQuery.error, "Failed to load interviews.")}
                                </p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => void teachingQuery.refetch()}
                                >
                                    Try again
                                </Button>
                            </CardContent>
                        </Card>
                    ) : filteredSessions.length === 0 ? (
                        <Card className="border-dashed">
                            <CardHeader>
                                <CardTitle className="text-base">
                                    {sessions.length === 0
                                        ? "No live interviews created yet"
                                        : "No interviews match your filter"}
                                </CardTitle>
                                <CardDescription>
                                    {sessions.length === 0
                                        ? "Click Create New Interview to set up a room code and configure your interview questions."
                                        : "Try adjusting your search keyword or status filter."}
                                </CardDescription>
                            </CardHeader>
                            {sessions.length === 0 && (
                                <CardContent>
                                    <Button type="button" onClick={() => setCreateOpen(true)}>
                                        <Plus className="mr-1.5 size-4" />
                                        Create New Interview
                                    </Button>
                                </CardContent>
                            )}
                        </Card>
                    ) : (
                        <div className="grid gap-4 md:grid-cols-2">
                            {filteredSessions.map((session) => {
                                const meta = SESSION_STATUS_META[session.status];
                                const joinUrl = buildAbsoluteJoinUrl(session.joinPath ?? session.roomCode);
                                const canCancel =
                                    session.status !== "CANCELLED" && session.status !== "COMPLETED";

                                return (
                                    <Card key={session.id} className="flex flex-col justify-between">
                                        <CardHeader className="space-y-2 pb-3">
                                            <div className="flex flex-wrap items-start justify-between gap-2">
                                                <div className="min-w-0 flex-1">
                                                    <CardTitle className="truncate text-base" title={session.title}>
                                                        {session.title}
                                                    </CardTitle>
                                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                                        Session #{session.id} ·{" "}
                                                        {session.roomMode === "GROUP" ? "Group / Class Call" : "1-on-1"}
                                                    </p>
                                                </div>
                                                <span
                                                    className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                                                >
                                                    {meta.label}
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
                                                    <CalendarClock className="size-3.5 shrink-0" />
                                                    <span>
                                                        {formatInterviewDateTime(session.scheduledStart)}
                                                        {session.scheduledEnd
                                                            ? ` → ${formatInterviewDateTime(session.scheduledEnd)}`
                                                            : ""}
                                                        {session.durationMinutes ? ` (${session.durationMinutes} min)` : ""}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <span>{session.questionCount} question(s)</span>
                                                    <span>·</span>
                                                    <span className="inline-flex items-center gap-1">
                                                        <Users className="size-3.5" />
                                                        {session.invitationCount} invited · {session.participantCount} joined
                                                    </span>
                                                </div>
                                            </div>

                                            {session.roomCode && (
                                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2">
                                                    <div>
                                                        <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                                                            Room Code
                                                        </span>
                                                        <p className="font-mono text-sm font-bold tracking-wider text-foreground">
                                                            {session.roomCode}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-1.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 px-2 text-[11px]"
                                                            onClick={() =>
                                                                void copyValue(
                                                                    session.roomCode!,
                                                                    `code-${session.id}`,
                                                                    "room code",
                                                                )
                                                            }
                                                        >
                                                            {copiedKey === `code-${session.id}` ? (
                                                                <Check className="mr-1 size-3" />
                                                            ) : (
                                                                <Copy className="mr-1 size-3" />
                                                            )}
                                                            Code
                                                        </Button>
                                                        {joinUrl && (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-7 px-2 text-[11px]"
                                                                onClick={() =>
                                                                    void copyValue(
                                                                        joinUrl,
                                                                        `link-${session.id}`,
                                                                        "join link",
                                                                    )
                                                                }
                                                            >
                                                                {copiedKey === `link-${session.id}` ? (
                                                                    <Check className="mr-1 size-3" />
                                                                ) : (
                                                                    <Copy className="mr-1 size-3" />
                                                                )}
                                                                Link
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {session.status !== "CANCELLED" && session.status !== "DRAFT" && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            className="h-7 text-xs"
                                                            onClick={() => navigate(`/interviews/${session.id}/room`)}
                                                        >
                                                            <Video className="mr-1 size-3.5" />
                                                            Open Live Room
                                                        </Button>
                                                    )}
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 text-xs"
                                                        onClick={() =>
                                                            setInviteTarget({
                                                                id: session.id,
                                                                title: session.title,
                                                            })
                                                        }
                                                    >
                                                        <Mail className="mr-1 size-3.5" />
                                                        Invite / Manage
                                                    </Button>
                                                </div>
                                                {canCancel && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 text-xs text-muted-foreground hover:text-destructive"
                                                        onClick={() => setSessionToCancel(session)}
                                                    >
                                                        <Ban className="mr-1 size-3.5" />
                                                        Cancel Session
                                                    </Button>
                                                )}
                                            </div>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>

            <CreateInterviewModal
                open={createOpen}
                onOpenChange={setCreateOpen}
                onInviteClick={(created) =>
                    setInviteTarget({ id: created.id, title: created.title })
                }
            />

            <InterviewInviteModal
                open={inviteTarget !== null}
                onOpenChange={(open) => {
                    if (!open) setInviteTarget(null);
                }}
                sessionId={inviteTarget?.id ?? null}
                sessionTitle={inviteTarget?.title ?? ""}
            />

            <Dialog
                open={sessionToCancel !== null}
                onOpenChange={(open) => {
                    if (!open && !cancelMutation.isPending) setSessionToCancel(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Cancel Interview Session?</DialogTitle>
                        <DialogDescription>
                            Cancelling <strong>{sessionToCancel?.title}</strong> will prevent candidates from joining using room code{" "}
                            <span className="font-mono">{sessionToCancel?.roomCode}</span>.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={cancelMutation.isPending}
                            onClick={() => setSessionToCancel(null)}
                        >
                            Keep Session
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={cancelMutation.isPending}
                            onClick={() => {
                                if (sessionToCancel) cancelMutation.mutate(sessionToCancel.id);
                            }}
                        >
                            {cancelMutation.isPending ? "Cancelling..." : "Confirm Cancel"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </MainLayout>
    );
}
