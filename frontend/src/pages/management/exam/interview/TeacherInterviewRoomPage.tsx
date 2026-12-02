import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    AlertCircle,
    ArrowLeft,
    Award,
    Camera,
    CameraOff,
    Check,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Copy,
    Eye,
    EyeOff,
    Link2,
    LoaderCircle,
    Mail,
    MessageSquareText,
    Mic,
    MicOff,
    PhoneOff,
    Plus,
    Radio,
    RefreshCw,
    Send,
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
import { Input } from "@/components/ui/input";
import { useGroupInterviewRtc } from "@/hooks/useGroupInterviewRtc";
import { useLiveInterviewRtc, type LiveInterviewRtcStatus } from "@/hooks/useLiveInterviewRtc";
import { usePermissions } from "@/hooks/usePermissions";
import type {
    InterviewEvaluationStatus,
    InterviewParticipantStatus,
    InterviewQuestionEvaluationItemDTO,
    InterviewQuestionType,
} from "@/types/features/interview-session";
import { STUDENT_ROLE, normalizeRole } from "@/utils/rbac.utils";
import { getErrorMessage } from "../examConfig";
import { GroupVideoGrid } from "./components/GroupVideoGrid";
import { InterviewInviteModal } from "./components/InterviewInviteModal";
import { InterviewRoomChatCard } from "./components/InterviewRoomChatCard";
import { SESSION_STATUS_META, buildAbsoluteJoinUrl } from "./components/interviewSessionUtils";

const RTC_STATUS_LABEL: Record<LiveInterviewRtcStatus, string> = {
    off: "Idle",
    connecting: "Connecting...",
    waiting: "Waiting for student",
    live: "Live",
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
    const [copiedLink, setCopiedLink] = useState(false);
    const [inviteOpen, setInviteOpen] = useState(false);
    const [confirmEndOpen, setConfirmEndOpen] = useState(false);
    const [selectedParticipantId, setSelectedParticipantId] = useState<number | null>(null);

    const [showAddQuestion, setShowAddQuestion] = useState(false);
    const [showUnansweredQuestions, setShowUnansweredQuestions] = useState(false);
    const [newQText, setNewQText] = useState("");
    const [newQType, setNewQType] = useState<InterviewQuestionType>("ORAL");
    const [newQMaxScore, setNewQMaxScore] = useState("10");

    const [draftScores, setDraftScores] = useState<Record<number, string>>({});
    const [draftComments, setDraftComments] = useState<Record<number, string>>({});
    const [draftEvalStatuses, setDraftEvalStatuses] = useState<
        Record<number, InterviewEvaluationStatus>
    >({});
    const [draftOverallFeedback, setDraftOverallFeedback] = useState("");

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
    const isGroupMode = room?.roomMode === "GROUP";
    const activeParticipant = room?.activeParticipant ?? null;
    const activeParticipants =
        room?.activeParticipants ?? (activeParticipant ? [activeParticipant] : []);
    const isSessionEnded =
        room?.sessionStatus === "COMPLETED" || room?.sessionStatus === "CANCELLED";

    const oneToOneEnabled = Boolean(
        !isStudentPreview &&
        !isGroupMode &&
        room?.isOwner &&
        !isSessionEnded &&
        activeParticipant &&
        (activeParticipant.status === "CALLED" || activeParticipant.status === "IN_INTERVIEW"),
    );

    const groupCallEnabled = Boolean(
        !isStudentPreview &&
        isGroupMode &&
        room?.isOwner &&
        !isSessionEnded &&
        room.sessionStatus !== "DRAFT",
    );

    const rtcOneToOne = useLiveInterviewRtc({
        sessionId: room?.sessionId,
        participantId: activeParticipant?.id,
        role: "TEACHER",
        enabled: oneToOneEnabled,
        initialCamEnabled: true,
        initialMicEnabled: true,
        onCallEnded: () => {
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
        },
    });

    const rtcGroup = useGroupInterviewRtc({
        sessionId: room?.sessionId,
        enabled: groupCallEnabled,
        initialCamEnabled: true,
        initialMicEnabled: true,
        onCallEnded: () => {
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
        },
    });

    const activeRtcStatus = isGroupMode ? rtcGroup.status : rtcOneToOne.status;
    const activeCamEnabled = isGroupMode ? rtcGroup.camEnabled : rtcOneToOne.camEnabled;
    const activeMicEnabled = isGroupMode ? rtcGroup.micEnabled : rtcOneToOne.micEnabled;
    const activeMediaError = isGroupMode ? rtcGroup.mediaError : rtcOneToOne.mediaError;
    const callEnabled = isGroupMode ? groupCallEnabled : oneToOneEnabled;

    useEffect(() => {
        const list = room?.participants ?? [];
        if (list.length === 0) {
            setSelectedParticipantId(null);
            return;
        }
        if (
            !isGroupMode &&
            activeParticipant &&
            selectedParticipantId !== activeParticipant.id &&
            !list.some((p) => p.id === selectedParticipantId)
        ) {
            setSelectedParticipantId(activeParticipant.id);
            return;
        }
        if (!selectedParticipantId || !list.some((p) => p.id === selectedParticipantId)) {
            setSelectedParticipantId(activeParticipant?.id ?? list[0].id);
        }
    }, [room?.participants, activeParticipant, isGroupMode, selectedParticipantId]);

    const questionsQuery = useQuery({
        queryKey: ["live-interview-questions", sessionId],
        queryFn: () => interviewSessionApi.listSessionQuestions(sessionId),
        enabled:
            validSessionId &&
            !isStudentPreview &&
            Boolean(room?.isOwner) &&
            typeof interviewSessionApi.listSessionQuestions === "function",
        retry: false,
    });

    const evalQuery = useQuery({
        queryKey: ["live-interview-participant-eval", sessionId, selectedParticipantId],
        queryFn: () =>
            interviewSessionApi.getParticipantEvaluations(sessionId, selectedParticipantId!),
        enabled:
            validSessionId &&
            !isStudentPreview &&
            Boolean(room?.isOwner) &&
            Boolean(selectedParticipantId) &&
            typeof interviewSessionApi.getParticipantEvaluations === "function",
        retry: false,
        refetchInterval: isSessionEnded ? false : 3000,
    });

    const evalSummary = evalQuery.data;

    useEffect(() => {
        if (!evalSummary) return;
        const nextScores: Record<number, string> = {};
        const nextComments: Record<number, string> = {};
        const nextStatuses: Record<number, InterviewEvaluationStatus> = {};
        for (const item of evalSummary.items) {
            nextScores[item.questionId] = item.score != null ? String(item.score) : "";
            nextComments[item.questionId] = item.feedback ?? "";
            nextStatuses[item.questionId] = item.evaluationStatus;
        }
        setDraftScores(nextScores);
        setDraftComments(nextComments);
        setDraftEvalStatuses(nextStatuses);
        setDraftOverallFeedback(evalSummary.overallFeedback ?? "");
    }, [evalSummary]);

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
    }, [isGroupMode, rtcOneToOne.remoteStream, activeParticipant?.id]);

    useEffect(() => {
        if (isGroupMode) return;
        const el = localVideoRef.current;
        if (!el) return;
        el.srcObject = rtcOneToOne.localStream;
        if (rtcOneToOne.localStream) void el.play().catch(() => undefined);
    }, [isGroupMode, rtcOneToOne.localStream, rtcOneToOne.camEnabled, oneToOneEnabled]);

    useEffect(() => {
        if (!callEnabled || (!isGroupMode && !activeParticipant)) {
            setElapsedSeconds(0);
            return;
        }
        setElapsedSeconds(0);
        const timer = window.setInterval(() => {
            setElapsedSeconds((prev) => prev + 1);
        }, 1000);
        return () => window.clearInterval(timer);
    }, [activeParticipant?.id, callEnabled, isGroupMode]);

    const callMutation = useMutation({
        mutationFn: (participantId: number) =>
            interviewSessionApi.callParticipant(sessionId, participantId),
        onSuccess: (called) => {
            setSelectedParticipantId(called.id);
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
            toast.success(`Calling ${called.studentName}...`);
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to call candidate")),
    });

    const callAllMutation = useMutation({
        mutationFn: () => interviewSessionApi.callAllWaiting(sessionId),
        onSuccess: (calledList) => {
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
            toast.success(`Admitted ${calledList.length} candidate(s) into the group call`);
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to admit all candidates")),
    });

    const completeMutation = useMutation({
        mutationFn: (participantId: number) =>
            interviewSessionApi.completeParticipant(sessionId, participantId),
        onSuccess: (done) => {
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-participant-eval", sessionId, done.id],
            });
            toast.success(`Completed call with ${done.studentName}`);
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

    const setPushedQuestionsMutation = useMutation({
        mutationFn: (questionIds: number[]) =>
            interviewSessionApi.setPushedQuestions(sessionId, questionIds),
        onSuccess: (_res, questionIds) => {
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-room-state", sessionId],
            });
            if (questionIds.length === 0) {
                toast.success("Cleared pushed questions");
            } else if (questionIds.length > 1) {
                toast.success(`Pushed ${questionIds.length} questions to candidate screen`);
            } else {
                toast.success("Pushed question to candidate screen");
            }
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to update pushed questions")),
    });

    const addQuestionMutation = useMutation({
        mutationFn: () =>
            interviewSessionApi.addSessionQuestion(sessionId, {
                questionText: newQText.trim(),
                questionType: newQType,
                maxScore: Number(newQMaxScore) > 0 ? Number(newQMaxScore) : 10,
            }),
        onSuccess: (created) => {
            setNewQText("");
            setShowAddQuestion(false);
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-questions", sessionId],
            });
            void queryClient.invalidateQueries({
                queryKey: ["live-interview-participant-eval", sessionId, selectedParticipantId],
            });
            toast.success(`Added question #${created.displayOrder}`);
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to add follow-up question")),
    });

    const evaluateMutation = useMutation({
        mutationFn: ({
            questionId,
            score,
            feedback,
            evaluationStatus,
        }: {
            questionId: number;
            score: number | null;
            feedback: string;
            evaluationStatus: InterviewEvaluationStatus;
        }) =>
            interviewSessionApi.evaluateQuestion(sessionId, selectedParticipantId!, questionId, {
                score,
                feedback,
                evaluationStatus,
            }),
        onSuccess: (updated) => {
            queryClient.setQueryData(
                ["live-interview-participant-eval", sessionId, selectedParticipantId],
                updated,
            );
            toast.success("Saved score & comment for student");
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to save evaluation")),
    });

    const overallEvalMutation = useMutation({
        mutationFn: () =>
            interviewSessionApi.saveOverallEvaluation(sessionId, selectedParticipantId!, {
                overallFeedback: draftOverallFeedback,
            }),
        onSuccess: (updated) => {
            queryClient.setQueryData(
                ["live-interview-participant-eval", sessionId, selectedParticipantId],
                updated,
            );
            toast.success("Saved overall feedback for student");
        },
        onError: (err) => toast.error(getErrorMessage(err, "Unable to save overall feedback")),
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

    const joinUrl = buildAbsoluteJoinUrl(room?.joinPath ?? room?.roomCode);

    const copyJoinLink = async () => {
        if (!joinUrl) return;
        try {
            await navigator.clipboard.writeText(joinUrl);
            setCopiedLink(true);
            toast.success("Copied join link");
            window.setTimeout(() => setCopiedLink(false), 1800);
        } catch {
            toast.error("Unable to copy join link");
        }
    };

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
    const waitingCount = participants.filter(
        (p) => p.status === "WAITING" || p.status === "SKIPPED",
    ).length;
    const questionsList = questionsQuery.data ?? [];
    const pushedQuestionIds =
        room.pushedQuestionIds && room.pushedQuestionIds.length > 0
            ? room.pushedQuestionIds
            : room.activeQuestionId != null
              ? [room.activeQuestionId]
              : [];
    const pushedQuestionSet = new Set(pushedQuestionIds);
    const allQuestionsPushed =
        questionsList.length > 0 && questionsList.every((q) => pushedQuestionSet.has(q.id));

    const togglePushQuestion = (questionId: number) => {
        const next = pushedQuestionSet.has(questionId)
            ? pushedQuestionIds.filter((id) => id !== questionId)
            : [...pushedQuestionIds, questionId];
        setPushedQuestionsMutation.mutate(next);
    };

    const allEvalItems = evalSummary?.items ?? [];
    const isItemAnsweredOrEvaluated = (item: InterviewQuestionEvaluationItemDTO) =>
        Boolean(item.answerText?.trim()) ||
        item.answerStatus === "SUBMITTED" ||
        item.answerStatus === "DRAFT" ||
        item.evaluationStatus === "GRADED" ||
        item.evaluationStatus === "SKIPPED" ||
        item.score != null ||
        Boolean(item.feedback?.trim());
    const answeredOrEvaluatedItems = allEvalItems.filter(isItemAnsweredOrEvaluated);
    const unansweredItems = allEvalItems.filter((item) => !isItemAnsweredOrEvaluated(item));

    const renderEvaluationItemCard = (item: InterviewQuestionEvaluationItemDTO) => {
        const hasWrittenAnswer = Boolean(item.answerText?.trim()) || item.answerStatus === "SUBMITTED";
        return (
            <div key={item.questionId} className="space-y-2.5 rounded-lg border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold">Q{item.displayOrder}</span>
                        <Badge variant="outline" className="text-[10px]">
                            {item.questionType}
                        </Badge>
                        <span className="text-muted-foreground">Max {item.maxScore} pts</span>
                        {hasWrittenAnswer ? (
                            <Badge className="bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px]">
                                Answered
                            </Badge>
                        ) : (
                            <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                Not answered
                            </Badge>
                        )}
                    </div>
                    <Badge variant="secondary" className="text-[10px]">
                        {item.evaluationStatus}
                    </Badge>
                </div>

                <p className="text-sm font-medium">{item.questionText}</p>
                {item.evaluationCriteria && (
                    <p className="rounded bg-muted/40 px-2.5 py-1.5 text-xs text-muted-foreground">
                        <strong>Rubric:</strong> {item.evaluationCriteria}
                    </p>
                )}

                <div className="rounded-md border bg-muted/20 p-2.5">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                        <span>Student Answer</span>
                        <span>{item.answerStatus ?? "NO_ANSWER"}</span>
                    </div>
                    <pre className="mt-1 whitespace-pre-wrap font-sans text-xs text-foreground">
                        {item.answerText || "Candidate has not submitted a written answer yet."}
                    </pre>
                </div>

                <div className="grid gap-2 sm:grid-cols-12">
                    <div className="flex items-center gap-1 sm:col-span-3">
                        <Input
                            type="number"
                            min="0"
                            max={item.maxScore}
                            step="0.5"
                            placeholder="Score"
                            className="h-8 text-xs"
                            value={draftScores[item.questionId] ?? ""}
                            onChange={(e) =>
                                setDraftScores((prev) => ({
                                    ...prev,
                                    [item.questionId]: e.target.value,
                                }))
                            }
                        />
                        <span className="shrink-0 text-xs text-muted-foreground">/ {item.maxScore}</span>
                    </div>
                    <select
                        aria-label={`Evaluation status for Q${item.displayOrder}`}
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs sm:col-span-2"
                        value={draftEvalStatuses[item.questionId] ?? "GRADED"}
                        onChange={(e) =>
                            setDraftEvalStatuses((prev) => ({
                                ...prev,
                                [item.questionId]: e.target.value as InterviewEvaluationStatus,
                            }))
                        }
                    >
                        <option value="GRADED">GRADED</option>
                        <option value="PENDING">PENDING</option>
                        <option value="SKIPPED">SKIPPED</option>
                    </select>
                    <Input
                        placeholder="Comment / feedback visible to student..."
                        className="h-8 text-xs sm:col-span-5"
                        value={draftComments[item.questionId] ?? ""}
                        onChange={(e) =>
                            setDraftComments((prev) => ({
                                ...prev,
                                [item.questionId]: e.target.value,
                            }))
                        }
                    />
                    <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-8 text-xs sm:col-span-2"
                        disabled={evaluateMutation.isPending}
                        onClick={() => {
                            const raw = draftScores[item.questionId];
                            const parsed = raw !== undefined && raw.trim() !== "" ? Number(raw) : null;
                            evaluateMutation.mutate({
                                questionId: item.questionId,
                                score: parsed,
                                feedback: draftComments[item.questionId] ?? "",
                                evaluationStatus: draftEvalStatuses[item.questionId] ?? "GRADED",
                            });
                        }}
                    >
                        Save
                    </Button>
                </div>
            </div>
        );
    };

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
                                <Badge variant="outline">
                                    {isGroupMode ? "Live Meeting" : "1-on-1 Strict"}
                                </Badge>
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

                    <div className="flex flex-wrap items-center gap-2">
                        {!isSessionEnded && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setInviteOpen(true)}
                            >
                                <Mail className="mr-1.5 size-3.5" />
                                Invite
                            </Button>
                        )}
                        {joinUrl && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void copyJoinLink()}
                            >
                                {copiedLink ? (
                                    <Check className="mr-1.5 size-3.5" />
                                ) : (
                                    <Link2 className="mr-1.5 size-3.5" />
                                )}
                                {copiedLink ? "Copied Link" : "Copy Join Link"}
                            </Button>
                        )}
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
                    {/* Left: Video Stage & Q&A / Evaluation */}
                    <section className="space-y-4 lg:col-span-8">
                        <div className="overflow-hidden rounded-xl border bg-slate-950 text-white">
                            {isGroupMode ? (
                                <div className="min-h-72 bg-slate-950">
                                    <div className="flex items-center justify-between border-b border-white/10 px-4 py-2 text-xs">
                                        <span className="inline-flex items-center gap-1.5">
                                            <Radio className="size-3" />
                                            {rtcGroup.remotePeers.length >= 2 ? "Group Room" : "Live Room"} ({1 + rtcGroup.remotePeers.length} connected • {activeParticipants.length} admitted)
                                        </span>
                                        <span className="text-slate-400">
                                            {RTC_STATUS_LABEL[activeRtcStatus]}
                                        </span>
                                    </div>
                                    <GroupVideoGrid
                                        localStream={rtcGroup.localStream}
                                        localCamEnabled={rtcGroup.camEnabled}
                                        localMicEnabled={rtcGroup.micEnabled}
                                        localLabel="You (Host)"
                                        remotePeers={rtcGroup.remotePeers}
                                        statusLabel={RTC_STATUS_LABEL[activeRtcStatus]}
                                        waitingTitle={
                                            isSessionEnded
                                                ? `Session ${room.sessionStatus.toLowerCase()}`
                                                : activeParticipants.length > 0
                                                  ? "Connecting to admitted participant..."
                                                  : "No active call yet"
                                        }
                                        waitingSubtitle={
                                            isSessionEnded
                                                ? "This interview session is closed."
                                                : activeParticipants.length > 0
                                                  ? "Waiting for participant video/audio stream over WebRTC."
                                                  : "Accept a waiting participant from the right sidebar to start the call."
                                        }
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

                                    {(!callEnabled || !hasRemoteVideo) && (
                                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/85 p-6 text-center">
                                            <Video className="size-9 text-slate-400" />
                                            <p className="text-sm font-semibold text-slate-100">
                                                {isSessionEnded
                                                    ? `Session ${room.sessionStatus.toLowerCase()}`
                                                    : activeParticipant
                                                        ? `${activeParticipant.studentName} — ${
                                                              rtcOneToOne.status === "live"
                                                                  ? "Candidate Camera Off"
                                                                  : activeParticipant.status === "CALLED"
                                                                    ? "Ringing candidate..."
                                                                    : RTC_STATUS_LABEL[rtcOneToOne.status]
                                                          }`
                                                        : "No active 1-1 call"}
                                            </p>
                                            <p className="max-w-md text-xs text-slate-400">
                                                {isSessionEnded
                                                    ? "This interview session is closed."
                                                    : activeParticipant
                                                        ? "Waiting for candidate video/audio stream to connect over WebRTC."
                                                        : "Select a waiting candidate from the Participants Queue and click Accept to admit them into the live interview."}
                                            </p>
                                        </div>
                                    )}

                                    <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center gap-1.5 rounded bg-black/65 px-2.5 py-1 text-[11px] font-medium">
                                            <Radio className="size-3" />
                                            {callEnabled ? RTC_STATUS_LABEL[rtcOneToOne.status] : "Idle"}
                                        </span>
                                        {rtcOneToOne.status === "live" && !rtcOneToOne.remoteMediaState.micEnabled && (
                                            <span className="inline-flex items-center gap-1 rounded bg-black/65 px-2 py-1 text-[11px]">
                                                <MicOff className="size-3" />
                                                Candidate Muted
                                            </span>
                                        )}
                                    </div>

                                    <div className="absolute bottom-3 right-3 h-28 w-44 overflow-hidden rounded-lg border border-white/20 bg-slate-900 shadow-lg">
                                        {callEnabled && rtcOneToOne.camEnabled && rtcOneToOne.localStream ? (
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
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900 px-4 py-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={activeCamEnabled ? "default" : "secondary"}
                                        disabled={!callEnabled}
                                        onClick={isGroupMode ? rtcGroup.toggleCam : rtcOneToOne.toggleCam}
                                    >
                                        {activeCamEnabled ? (
                                            <Camera className="mr-1.5 size-3.5" />
                                        ) : (
                                            <CameraOff className="mr-1.5 size-3.5" />
                                        )}
                                        {activeCamEnabled ? "Cam On" : "Cam Off"}
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={activeMicEnabled ? "secondary" : "destructive"}
                                        disabled={!callEnabled}
                                        onClick={isGroupMode ? rtcGroup.toggleMic : rtcOneToOne.toggleMic}
                                    >
                                        {activeMicEnabled ? (
                                            <Mic className="mr-1.5 size-3.5" />
                                        ) : (
                                            <MicOff className="mr-1.5 size-3.5" />
                                        )}
                                        {activeMicEnabled ? "Mic On" : "Muted"}
                                    </Button>
                                    {callEnabled && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="border-white/20 bg-transparent text-white hover:bg-white/10"
                                            onClick={isGroupMode ? rtcGroup.reconnect : rtcOneToOne.reconnect}
                                        >
                                            <RefreshCw className="mr-1.5 size-3.5" />
                                            Reconnect
                                        </Button>
                                    )}
                                </div>

                                {!isGroupMode && activeParticipant && !isSessionEnded && (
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

                        {/* Phase F: Question Controller */}
                        <Card>
                            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b pb-3">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                        <span>Question Control</span>
                                        {questionsList.length > 0 && (
                                            <Badge variant="outline" className="text-[11px] font-medium">
                                                Pushed {pushedQuestionIds.length} / {questionsList.length}
                                            </Badge>
                                        )}
                                    </CardTitle>
                                    <p className="text-xs text-muted-foreground">
                                        Push one, multiple, or all questions to candidates at once, or add a live follow-up question.
                                    </p>
                                </div>
                                {!isSessionEnded && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        {questionsList.length > 0 && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant={allQuestionsPushed ? "secondary" : "default"}
                                                className="h-8 text-xs"
                                                disabled={allQuestionsPushed || setPushedQuestionsMutation.isPending}
                                                onClick={() =>
                                                    setPushedQuestionsMutation.mutate(
                                                        questionsList.map((q) => q.id),
                                                    )
                                                }
                                            >
                                                <Eye className="mr-1 size-3.5" />
                                                Push All ({questionsList.length})
                                            </Button>
                                        )}
                                        {pushedQuestionIds.length > 0 && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-8 text-xs"
                                                disabled={setPushedQuestionsMutation.isPending}
                                                onClick={() => setPushedQuestionsMutation.mutate([])}
                                            >
                                                <EyeOff className="mr-1 size-3.5" />
                                                Hide All
                                            </Button>
                                        )}
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            className="h-8 text-xs"
                                            onClick={() => setShowAddQuestion((v) => !v)}
                                        >
                                            <Plus className="mr-1 size-3.5" />
                                            Add Question
                                        </Button>
                                    </div>
                                )}
                            </CardHeader>
                            <CardContent className="space-y-3 pt-4">
                                {showAddQuestion && !isSessionEnded && (
                                    <form
                                        className="space-y-2.5 rounded-lg border bg-muted/30 p-3"
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            if (!newQText.trim()) return;
                                            addQuestionMutation.mutate();
                                        }}
                                    >
                                        <textarea
                                            className="min-h-16 w-full rounded-md border border-input bg-background px-3 py-2 text-xs outline-none"
                                            placeholder="Enter follow-up interview question..."
                                            value={newQText}
                                            onChange={(e) => setNewQText(e.target.value)}
                                        />
                                        <div className="flex flex-wrap items-center gap-2">
                                            <select
                                                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                                                value={newQType}
                                                onChange={(e) =>
                                                    setNewQType(e.target.value as InterviewQuestionType)
                                                }
                                            >
                                                <option value="ORAL">ORAL</option>
                                                <option value="ESSAY">ESSAY</option>
                                                <option value="CODING">CODING</option>
                                            </select>
                                            <Input
                                                type="number"
                                                min="1"
                                                step="0.5"
                                                className="h-8 w-20 text-xs"
                                                value={newQMaxScore}
                                                onChange={(e) => setNewQMaxScore(e.target.value)}
                                            />
                                            <span className="text-xs text-muted-foreground">pts</span>
                                            <Button
                                                type="submit"
                                                size="sm"
                                                className="ml-auto h-8 text-xs"
                                                disabled={!newQText.trim() || addQuestionMutation.isPending}
                                            >
                                                <Send className="mr-1 size-3" />
                                                Save Snapshot
                                            </Button>
                                        </div>
                                    </form>
                                )}

                                {questionsList.length === 0 ? (
                                    <p className="text-xs text-muted-foreground">
                                        No questions configured in this session yet. Click &ldquo;Add Question&rdquo; above to add one.
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {questionsList.map((q) => {
                                            const isActive = pushedQuestionSet.has(q.id);
                                            return (
                                                <div
                                                    key={q.id}
                                                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-xs ${
                                                        isActive ? "border-primary bg-primary/5" : ""
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <span className="font-semibold">
                                                                Q{q.displayOrder}
                                                            </span>
                                                            <Badge variant="outline" className="text-[10px]">
                                                                {q.questionType}
                                                            </Badge>
                                                            <span className="text-muted-foreground">
                                                                Max {q.maxScore} pts
                                                            </span>
                                                            {isActive && (
                                                                <Badge className="text-[10px]">
                                                                    Active on Student Screen
                                                                </Badge>
                                                            )}
                                                        </div>
                                                        <p className="mt-1 text-sm">{q.questionText}</p>
                                                    </div>
                                                    {!isSessionEnded && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant={isActive ? "default" : "outline"}
                                                            className="h-7 px-2.5 text-[11px]"
                                                            disabled={setPushedQuestionsMutation.isPending}
                                                            onClick={() => togglePushQuestion(q.id)}
                                                        >
                                                            {isActive ? (
                                                                <>
                                                                    <EyeOff className="mr-1 size-3" />
                                                                    Hide
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Eye className="mr-1 size-3" />
                                                                    Push Active
                                                                </>
                                                            )}
                                                        </Button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </CardContent>
                        </Card>

                        {/* Phase G: Candidate Answers, Scoring & Teacher Comments */}
                        {selectedParticipantId && evalSummary && (
                            <Card>
                                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 border-b pb-3">
                                    <div>
                                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                            <MessageSquareText className="size-4 text-muted-foreground" />
                                            Answers, Grading & Teacher Comments — {evalSummary.studentName}
                                        </CardTitle>
                                        <p className="text-xs text-muted-foreground">
                                            Comments and scores saved here are visible to the student in their interview view.
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        {allEvalItems.length > 0 && (
                                            <>
                                                <Badge
                                                    variant="outline"
                                                    className="border-emerald-500/30 bg-emerald-500/10 text-[11px] text-emerald-700 dark:text-emerald-300"
                                                >
                                                    Done / Graded ({answeredOrEvaluatedItems.length})
                                                </Badge>
                                                <Badge
                                                    variant="outline"
                                                    className="text-[11px] text-muted-foreground"
                                                >
                                                    Not Answered ({unansweredItems.length})
                                                </Badge>
                                            </>
                                        )}
                                        <Badge variant="outline" className="gap-1 text-xs">
                                            <Award className="size-3.5" />
                                            {evalSummary.totalScore != null
                                                ? `${evalSummary.totalScore.toFixed(2)} / 10`
                                                : "Unscored"}
                                        </Badge>
                                        {evalSummary.rawMaxScore != null && evalSummary.rawMaxScore > 0 && (
                                            <span className="text-xs text-muted-foreground">
                                                ({evalSummary.rawEarnedScore ?? 0} / {evalSummary.rawMaxScore})
                                            </span>
                                        )}
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-4 pt-4">
                                    {allEvalItems.length === 0 ? (
                                        <p className="text-xs text-muted-foreground">
                                            Add questions above to record answers, scores, and comments.
                                        </p>
                                    ) : (
                                        <>
                                            {answeredOrEvaluatedItems.length > 0 ? (
                                                <div className="space-y-3">
                                                    {answeredOrEvaluatedItems.map(renderEvaluationItemCard)}
                                                </div>
                                            ) : (
                                                <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-xs text-muted-foreground">
                                                    No answered or graded questions yet ({unansweredItems.length} pending below).
                                                </div>
                                            )}

                                            {unansweredItems.length > 0 && (
                                                <div className="rounded-lg border bg-muted/20 p-3 space-y-3">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <div className="space-y-1">
                                                            <span className="text-xs font-semibold text-foreground">
                                                                Not Answered Yet ({unansweredItems.length})
                                                            </span>
                                                            <div className="flex flex-wrap gap-1.5">
                                                                {unansweredItems.map((u) => (
                                                                    <span
                                                                        key={u.questionId}
                                                                        className="rounded border bg-background px-2 py-0.5 text-[11px] text-muted-foreground"
                                                                    >
                                                                        Q{u.displayOrder} · {u.questionType}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </div>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            className="h-7 gap-1 px-2.5 text-xs"
                                                            onClick={() =>
                                                                setShowUnansweredQuestions((v) => !v)
                                                            }
                                                        >
                                                            {showUnansweredQuestions ? (
                                                                <>
                                                                    <ChevronUp className="size-3.5" />
                                                                    Hide ({unansweredItems.length})
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <ChevronDown className="size-3.5" />
                                                                    Show ({unansweredItems.length})
                                                                </>
                                                            )}
                                                        </Button>
                                                    </div>

                                                    {showUnansweredQuestions && (
                                                        <div className="space-y-3 pt-1">
                                                            {unansweredItems.map(renderEvaluationItemCard)}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </>
                                    )}

                                    <div className="space-y-2 border-t pt-3">
                                        <label className="text-xs font-semibold">
                                            Overall Teacher Comment (visible to student)
                                        </label>
                                        <textarea
                                            className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-xs outline-none"
                                            placeholder="Write overall interview comments & recommendations for this student..."
                                            value={draftOverallFeedback}
                                            onChange={(e) => setDraftOverallFeedback(e.target.value)}
                                        />
                                        <div className="flex justify-end">
                                            <Button
                                                type="button"
                                                size="sm"
                                                disabled={overallEvalMutation.isPending}
                                                onClick={() => overallEvalMutation.mutate()}
                                            >
                                                Save Overall Comment
                                            </Button>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        )}
                    </section>

                    {/* Right: Participants Queue */}
                    <aside className="lg:col-span-4">
                        <Card>
                            <CardHeader className="space-y-2 border-b pb-3">
                                <div className="flex items-center justify-between gap-2">
                                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                                        <Users className="size-4 text-muted-foreground" />
                                        Participants ({participants.length})
                                    </CardTitle>
                                    {isGroupMode && !isSessionEnded && waitingCount > 0 && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            className="h-7 px-2.5 text-xs"
                                            disabled={callAllMutation.isPending}
                                            onClick={() => callAllMutation.mutate()}
                                        >
                                            <CheckCircle2 className="mr-1 size-3" />
                                            Accept All ({waitingCount})
                                        </Button>
                                    )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    {isGroupMode
                                        ? "Click Accept to admit waiting participants into the call, or Accept All. Click any participant to inspect/grade."
                                        : "Strict 1-1 mode: finish the active candidate before accepting the next. Click any student to inspect/grade."}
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
                                        const isSelected = selectedParticipantId === p.id;
                                        const callDisabled =
                                            (!isGroupMode && hasActiveCandidate) ||
                                            callMutation.isPending;

                                        return (
                                            <div
                                                key={p.id}
                                                onClick={() => setSelectedParticipantId(p.id)}
                                                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-3 transition ${
                                                    isSelected
                                                        ? "border-primary bg-primary/5"
                                                        : "hover:bg-muted/30"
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

                                                <div
                                                    className="shrink-0"
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    {canCall && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            className="h-7 px-2.5 text-xs"
                                                            disabled={callDisabled}
                                                            title={
                                                                !isGroupMode && hasActiveCandidate
                                                                    ? "Finish the active 1-1 candidate call first"
                                                                    : "Accept student into live interview"
                                                            }
                                                            onClick={() => callMutation.mutate(p.id)}
                                                        >
                                                            <CheckCircle2 className="mr-1 size-3" />
                                                            Accept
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

                        <InterviewRoomChatCard
                            sessionId={sessionId}
                            enabled={Boolean(room)}
                            disabled={isSessionEnded}
                        />
                    </aside>
                </div>
            </div>

            <Dialog open={confirmEndOpen} onOpenChange={setConfirmEndOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>End Live Interview Session?</DialogTitle>
                        <DialogDescription>
                            Ending <strong>{room.title}</strong> will close any active WebRTC calls and mark this session as completed.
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

            <InterviewInviteModal
                open={inviteOpen}
                onOpenChange={setInviteOpen}
                sessionId={room.sessionId}
                sessionTitle={room.title}
            />
        </MainLayout>
    );
}
