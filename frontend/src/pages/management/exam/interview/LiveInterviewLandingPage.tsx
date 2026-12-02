import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
    AlertCircle,
    Archive,
    ArchiveRestore,
    Ban,
    CalendarClock,
    Check,
    Copy,
    KeyRound,
    ListChecks,
    LoaderCircle,
    Mail,
    Plus,
    RefreshCw,
    Search,
    Trash2,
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
    const [viewTab, setViewTab] = useState<"ACTIVE" | "ARCHIVED" | "ALL">("ACTIVE");
    const [statusFilter, setStatusFilter] = useState<"ALL" | InterviewSessionStatus>("ALL");
    const [joinInput, setJoinInput] = useState("");
    const [resolvedPreview, setResolvedPreview] = useState<InterviewJoinResolveDTO | null>(null);
    const [copiedKey, setCopiedKey] = useState<string | null>(null);
    const [sessionToCancel, setSessionToCancel] = useState<InterviewSessionSummaryDTO | null>(null);
    const [sessionToDelete, setSessionToDelete] = useState<InterviewSessionSummaryDTO | null>(null);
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
            toast.success("Interview session cancelled and moved to Archive / History");
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Failed to cancel interview session."));
        },
    });

    const archiveMutation = useMutation({
        mutationFn: ({ sessionId, archived }: { sessionId: number; archived: boolean }) =>
            archived
                ? interviewSessionApi.archiveSession(sessionId)
                : interviewSessionApi.unarchiveSession(sessionId),
        onSuccess: (_res, vars) => {
            void queryClient.invalidateQueries({ queryKey: ["interview-sessions-teaching"] });
            toast.success(vars.archived ? "Moved interview to Archive" : "Restored interview to Active");
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Failed to update archive status."));
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (sessionId: number) => interviewSessionApi.deleteSession(sessionId),
        onSuccess: () => {
            setSessionToDelete(null);
            void queryClient.invalidateQueries({ queryKey: ["interview-sessions-teaching"] });
            toast.success("Interview session deleted");
        },
        onError: (err) => {
            toast.error(getErrorMessage(err, "Failed to delete interview session."));
        },
    });

    const sessions = teachingQuery.data ?? [];

    const isSessionArchivedOrFinished = (s: InterviewSessionSummaryDTO) =>
        Boolean(s.archived) || s.status === "COMPLETED" || s.status === "CANCELLED";

    const activeCount = useMemo(
        () => sessions.filter((s) => !isSessionArchivedOrFinished(s)).length,
        [sessions],
    );
    const archivedCount = useMemo(
        () => sessions.filter((s) => isSessionArchivedOrFinished(s)).length,
        [sessions],
    );

    const filteredSessions = useMemo(() => {
        const keyword = searchText.trim().toLowerCase();
        return sessions.filter((s) => {
            const isArchivedItem = isSessionArchivedOrFinished(s);
            if (viewTab === "ACTIVE" && isArchivedItem) return false;
            if (viewTab === "ARCHIVED" && !isArchivedItem) return false;
            if (statusFilter !== "ALL" && s.status !== statusFilter) return false;
            if (!keyword) return true;
            return (
                s.title.toLowerCase().includes(keyword) ||
                (s.roomCode ?? "").toLowerCase().includes(keyword) ||
                (s.description ?? "").toLowerCase().includes(keyword)
            );
        });
    }, [sessions, searchText, statusFilter, viewTab]);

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
            <section className="flex flex-col gap-5">
                <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-4">
                    <div>
                        <p className="text-sm text-muted-foreground">Assessment Management</p>
                        <h1 className="mt-1 text-2xl font-bold tracking-tight">
                            Live Interviews
                        </h1>
                        <p className="mt-1 text-xs text-muted-foreground">
                            Create a live meeting room, snapshot Question Bank items, and share the join link or room code.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" onClick={() => setCreateOpen(true)}>
                            <Plus className="mr-2 size-4" />
                            Create New Interview
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => void teachingQuery.refetch()}
                            disabled={teachingQuery.isFetching}
                        >
                            <RefreshCw
                                className={`mr-2 size-4 ${teachingQuery.isFetching ? "animate-spin" : ""}`}
                            />
                            Refresh
                        </Button>
                    </div>
                </header>

                {/* Summary + Check Room strip matching Exam Management form */}
                <div className="grid gap-4 rounded-lg border border-l-4 border-l-primary bg-card p-4 lg:grid-cols-12 lg:items-center">
                    <div className="flex items-center gap-3 lg:col-span-5">
                        <Video className="size-6 shrink-0 text-primary" />
                        <div>
                            <p className="text-2xl font-semibold tabular-nums leading-none">
                                {activeCount}
                            </p>
                            <p className="mt-1 text-sm text-muted-foreground">
                                {activeCount === 1 ? "active interview" : "active interviews"} ·{" "}
                                {archivedCount} in Archive / History
                            </p>
                        </div>
                    </div>

                    <div className="lg:col-span-7">
                        <form
                            className="flex flex-col gap-2 sm:flex-row"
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
                                    placeholder="Verify room code or paste join link..."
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
                            <div className="mt-2.5 rounded-md border bg-muted/30 p-3 text-xs">
                                {resolvedPreview.canJoin ? (
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="min-w-0 space-y-0.5">
                                            <div className="flex items-center gap-2 font-medium text-foreground">
                                                <span className="truncate">{resolvedPreview.title}</span>
                                                {resolvedPreview.sessionStatus && (
                                                    <Badge variant="outline">
                                                        {SESSION_STATUS_META[resolvedPreview.sessionStatus].label}
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="text-muted-foreground">
                                                Code:{" "}
                                                <span className="font-mono font-semibold text-foreground">
                                                    {resolvedPreview.roomCode}
                                                </span>{" "}
                                                · Host: {resolvedPreview.ownerName}
                                            </p>
                                        </div>
                                        {resolvedPreview.isOwner && resolvedPreview.sessionId && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                className="h-7 text-xs"
                                                onClick={() =>
                                                    navigate(`/interviews/${resolvedPreview.sessionId}/room`)
                                                }
                                            >
                                                <Video className="mr-1 size-3.5" />
                                                Open Live Room
                                            </Button>
                                        )}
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
                </div>

                {/* Tabs & Filters Bar matching Exam Management toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border bg-muted/40 p-1">
                        <button
                            type="button"
                            onClick={() => {
                                setViewTab("ACTIVE");
                                setStatusFilter("ALL");
                            }}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                viewTab === "ACTIVE"
                                    ? "bg-background text-foreground shadow-sm"
                                    : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            Active ({activeCount})
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setViewTab("ARCHIVED");
                                setStatusFilter("ALL");
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                viewTab === "ARCHIVED"
                                    ? "bg-background text-foreground shadow-sm"
                                    : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            <Archive className="size-3.5" />
                            Archive / History ({archivedCount})
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setViewTab("ALL");
                                setStatusFilter("ALL");
                            }}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                viewTab === "ALL"
                                    ? "bg-background text-foreground shadow-sm"
                                    : "text-muted-foreground hover:text-foreground"
                            }`}
                        >
                            All ({sessions.length})
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative w-64">
                            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                aria-label="Search interviews"
                                className="pl-9"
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
                            {viewTab !== "ARCHIVED" && <option value="WAITING">Open / Waiting</option>}
                            {viewTab !== "ARCHIVED" && <option value="SCHEDULED">Scheduled</option>}
                            {viewTab !== "ARCHIVED" && <option value="IN_PROGRESS">In Progress</option>}
                            {viewTab !== "ARCHIVED" && <option value="DRAFT">Draft</option>}
                            {viewTab !== "ACTIVE" && <option value="COMPLETED">Completed</option>}
                            {viewTab !== "ACTIVE" && <option value="CANCELLED">Cancelled</option>}
                        </select>
                    </div>
                </div>

                {/* Cards Grid matching Exam Management (3 columns on xl) */}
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
                                    : viewTab === "ACTIVE" && activeCount === 0
                                      ? "No active interviews right now"
                                      : viewTab === "ARCHIVED" && archivedCount === 0
                                        ? "Archive is empty"
                                        : "No interviews match your filter"}
                            </CardTitle>
                            <CardDescription>
                                {sessions.length === 0
                                    ? "Click Create New Interview to set up a 1-on-1 or Group room and configure your questions."
                                    : viewTab === "ACTIVE" && activeCount === 0
                                      ? `You have ${archivedCount} completed, cancelled, or archived interview(s) stored in Archive / History.`
                                      : viewTab === "ARCHIVED" && archivedCount === 0
                                        ? "Completed, cancelled, or manually archived interviews will be kept here."
                                        : "Try adjusting your search keyword, mode, or status filter."}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-wrap items-center gap-2">
                            {sessions.length === 0 && (
                                <Button type="button" onClick={() => setCreateOpen(true)}>
                                    <Plus className="mr-1.5 size-4" />
                                    Create New Interview
                                </Button>
                            )}
                            {viewTab === "ACTIVE" && activeCount === 0 && archivedCount > 0 && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setViewTab("ARCHIVED");
                                        setStatusFilter("ALL");
                                    }}
                                >
                                    <Archive className="mr-1.5 size-4" />
                                    Open Archive / History ({archivedCount})
                                </Button>
                            )}
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid min-w-0 max-w-full gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {filteredSessions.map((session) => {
                            const meta = SESSION_STATUS_META[session.status];
                            const joinUrl = buildAbsoluteJoinUrl(session.joinPath ?? session.roomCode);
                            const canCancel =
                                session.status !== "CANCELLED" && session.status !== "COMPLETED";

                            return (
                                <div
                                    key={session.id}
                                    className="flex min-w-0 max-w-full flex-col justify-between gap-3 rounded-lg border bg-card p-4 shadow-sm transition hover:border-primary/40"
                                >
                                    <div className="space-y-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0 flex-1">
                                                <h2
                                                    className="line-clamp-2 break-words text-base font-semibold leading-snug"
                                                    title={session.title}
                                                >
                                                    {session.title}
                                                </h2>
                                                <p className="mt-0.5 text-xs text-muted-foreground">
                                                    Session #{session.id}
                                                </p>
                                            </div>
                                            <span
                                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
                                            >
                                                {meta.label}
                                            </span>
                                        </div>

                                        {session.description && (
                                            <p className="line-clamp-2 text-xs text-muted-foreground">
                                                {session.description}
                                            </p>
                                        )}

                                        <div className="grid gap-1.5 border-t pt-3 text-xs">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                                                    <CalendarClock className="size-3.5 shrink-0" />
                                                    Schedule
                                                </span>
                                                <span className="truncate font-medium">
                                                    {formatInterviewDateTime(session.scheduledStart)}
                                                    {session.durationMinutes
                                                        ? ` (${session.durationMinutes} min)`
                                                        : ""}
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                                                    <ListChecks className="size-3.5 shrink-0" />
                                                    Questions
                                                </span>
                                                <span className="font-medium">
                                                    {session.questionCount} question(s)
                                                </span>
                                            </div>
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                                                    <Users className="size-3.5 shrink-0" />
                                                    Participants
                                                </span>
                                                <span className="font-medium">
                                                    {session.invitationCount} invited · {session.participantCount} joined
                                                </span>
                                            </div>
                                        </div>

                                        {session.roomCode && (
                                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-2 text-xs">
                                                <div>
                                                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                                                        Room Code
                                                    </span>
                                                    <p className="font-mono text-sm font-bold tracking-wider text-foreground">
                                                        {session.roomCode}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-1">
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
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t pt-3">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {session.status !== "CANCELLED" && session.status !== "DRAFT" && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    className="h-7 text-xs"
                                                    onClick={() => navigate(`/interviews/${session.id}/room`)}
                                                >
                                                    <Video className="mr-1 size-3.5" />
                                                    {session.status === "COMPLETED" ? "View Results" : "Open Live Room"}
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
                                                Invite
                                            </Button>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-0.5">
                                            {!session.archived &&
                                                session.status !== "IN_PROGRESS" &&
                                                session.status !== "COMPLETED" &&
                                                session.status !== "CANCELLED" && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                                        disabled={archiveMutation.isPending}
                                                        onClick={() =>
                                                            archiveMutation.mutate({
                                                                sessionId: session.id,
                                                                archived: true,
                                                            })
                                                        }
                                                    >
                                                        <Archive className="mr-1 size-3.5" />
                                                        Archive
                                                    </Button>
                                                )}
                                            {session.archived &&
                                                session.status !== "COMPLETED" &&
                                                session.status !== "CANCELLED" && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                                        disabled={archiveMutation.isPending}
                                                        onClick={() =>
                                                            archiveMutation.mutate({
                                                                sessionId: session.id,
                                                                archived: false,
                                                            })
                                                        }
                                                    >
                                                        <ArchiveRestore className="mr-1 size-3.5" />
                                                        Restore
                                                    </Button>
                                                )}
                                            {canCancel && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                                                    onClick={() => setSessionToCancel(session)}
                                                >
                                                    <Ban className="mr-1 size-3.5" />
                                                    Cancel
                                                </Button>
                                            )}
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                className="h-7 px-2 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                disabled={deleteMutation.isPending}
                                                onClick={() => setSessionToDelete(session)}
                                            >
                                                <Trash2 className="mr-1 size-3.5" />
                                                Delete
                                            </Button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>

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

            <Dialog
                open={sessionToDelete !== null}
                onOpenChange={(open) => {
                    if (!open && !deleteMutation.isPending) setSessionToDelete(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Delete Interview Session?</DialogTitle>
                        <DialogDescription>
                            This will permanently remove <strong>{sessionToDelete?.title}</strong> (
                            <span className="font-mono">{sessionToDelete?.roomCode}</span>) from My Interviews and Archive.
                            {sessionToDelete?.status === "IN_PROGRESS" &&
                                " Warning: this interview is currently In Progress."}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={deleteMutation.isPending}
                            onClick={() => setSessionToDelete(null)}
                        >
                            Keep Session
                        </Button>
                        <Button
                            type="button"
                            variant="destructive"
                            disabled={deleteMutation.isPending}
                            onClick={() => {
                                if (sessionToDelete) deleteMutation.mutate(sessionToDelete.id);
                            }}
                        >
                            {deleteMutation.isPending ? "Deleting..." : "Confirm Delete"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </MainLayout>
    );
}
