import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    CheckCircle2,
    Copy,
    LoaderCircle,
    Video,
} from "lucide-react";
import { toast } from "sonner";

import { interviewSessionApi } from "@/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { usePermissions } from "@/hooks/usePermissions";
import type {
    CreateInterviewSessionRequest,
    InterviewRoomMode,
    InterviewSessionDTO,
    InterviewSessionStatus,
} from "@/types/features/interview-session";
import { getErrorMessage } from "../../examConfig";
import { InterviewQuestionBuilder } from "./InterviewQuestionBuilder";
import {
    buildAbsoluteJoinUrl,
    formatInterviewDateTime,
    type DraftInterviewQuestion,
} from "./interviewSessionUtils";

interface CreateInterviewModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onCreated?: (session: InterviewSessionDTO) => void;
    onInviteClick?: (session: InterviewSessionDTO) => void;
}

type ModalStep = "info" | "questions" | "preview" | "created";

function toLocalDateTimeString(value: string): string | undefined {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    // HTML datetime-local produces YYYY-MM-DDTHH:mm; pad seconds for Spring LocalDateTime.
    return trimmed.length === 16 ? `${trimmed}:00` : trimmed;
}

export function CreateInterviewModal({
    open,
    onOpenChange,
    onCreated,
    onInviteClick,
}: CreateInterviewModalProps) {
    const queryClient = useQueryClient();
    const { hasPermission } = usePermissions();
    const canReadQuestionBank = hasPermission("QUESTION_READ");

    const [step, setStep] = useState<ModalStep>("info");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [scheduledStart, setScheduledStart] = useState("");
    const [scheduledEnd, setScheduledEnd] = useState("");
    const [durationMinutes, setDurationMinutes] = useState("");
    const [allowQuestionNavigation, setAllowQuestionNavigation] = useState(false);
    const [initialStatus, setInitialStatus] = useState<InterviewSessionStatus>("WAITING");
    const [roomMode, setRoomMode] = useState<InterviewRoomMode>("ONE_TO_ONE");
    const [draftQuestions, setDraftQuestions] = useState<DraftInterviewQuestion[]>([]);
    const [formError, setFormError] = useState<string | null>(null);
    const [createdSession, setCreatedSession] = useState<InterviewSessionDTO | null>(null);
    const [copiedField, setCopiedField] = useState<"code" | "link" | null>(null);

    const resetState = () => {
        setStep("info");
        setTitle("");
        setDescription("");
        setScheduledStart("");
        setScheduledEnd("");
        setDurationMinutes("");
        setAllowQuestionNavigation(false);
        setInitialStatus("WAITING");
        setRoomMode("ONE_TO_ONE");
        setDraftQuestions([]);
        setFormError(null);
        setCreatedSession(null);
        setCopiedField(null);
    };

    const handleClose = (nextOpen: boolean) => {
        if (!nextOpen && createMutation.isPending) return;
        if (!nextOpen) {
            resetState();
        }
        onOpenChange(nextOpen);
    };

    const validateBasicInfo = (): string | null => {
        if (!title.trim()) {
            return "Interview title is required.";
        }
        if (title.trim().length > 200) {
            return "Interview title must be at most 200 characters.";
        }
        if (scheduledStart && scheduledEnd) {
            const startMs = new Date(scheduledStart).getTime();
            const endMs = new Date(scheduledEnd).getTime();
            if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs <= startMs) {
                return "Scheduled end time must be after scheduled start time.";
            }
        }
        if (durationMinutes.trim()) {
            const parsed = Number(durationMinutes);
            if (!Number.isInteger(parsed) || parsed < 1) {
                return "Duration must be at least 1 minute.";
            }
        }
        return null;
    };

    const createMutation = useMutation({
        mutationFn: async () => {
            const payload: CreateInterviewSessionRequest = {
                title: title.trim(),
                description: description.trim() || undefined,
                scheduledStart: toLocalDateTimeString(scheduledStart),
                scheduledEnd: toLocalDateTimeString(scheduledEnd),
                durationMinutes: durationMinutes.trim() ? Number(durationMinutes) : undefined,
                allowQuestionNavigation,
                initialStatus,
                roomMode,
                initialQuestions: draftQuestions.map((q) => ({
                    sourceQuestionId: q.sourceQuestionId ?? undefined,
                    questionText: q.sourceQuestionId ? undefined : q.questionText,
                    questionType: q.sourceQuestionId ? undefined : q.questionType,
                    topic: q.topic || undefined,
                    evaluationCriteria: q.evaluationCriteria || undefined,
                    timeLimitSeconds: q.timeLimitSeconds ?? undefined,
                    maxScore: q.maxScore ?? 10,
                })),
            };
            return interviewSessionApi.createSession(payload);
        },
        onSuccess: (session) => {
            setCreatedSession(session);
            setStep("created");
            setFormError(null);
            void queryClient.invalidateQueries({ queryKey: ["interview-sessions-teaching"] });
            onCreated?.(session);
            toast.success("Live interview session created");
        },
        onError: (err) => {
            const msg = getErrorMessage(err, "Failed to create live interview session.");
            setFormError(msg);
            toast.error(msg);
        },
    });

    const handleNextFromInfo = () => {
        const err = validateBasicInfo();
        if (err) {
            setFormError(err);
            return;
        }
        setFormError(null);
        setStep("questions");
    };

    const handleSubmit = () => {
        const err = validateBasicInfo();
        if (err) {
            setFormError(err);
            setStep("info");
            return;
        }
        setFormError(null);
        createMutation.mutate();
    };

    const copyText = async (value: string, field: "code" | "link") => {
        try {
            await navigator.clipboard.writeText(value);
            setCopiedField(field);
            toast.success(field === "code" ? "Copied room code" : "Copied join link");
            window.setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 2000);
        } catch {
            toast.error("Unable to copy to clipboard");
        }
    };

    const joinUrl = buildAbsoluteJoinUrl(createdSession?.joinPath ?? createdSession?.roomCode);

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent
                className={`flex max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(96vw,84rem)] ${
                    step === "questions" ? "h-[92vh] max-h-[92vh]" : "max-h-[92vh]"
                }`}
            >
                <DialogHeader className="shrink-0 border-b px-6 py-3">
                    <div className="flex items-center justify-between gap-4 pr-6">
                        <div className="flex items-center gap-2.5">
                            <div className="flex size-8 items-center justify-center rounded-md border bg-muted">
                                <Video className="size-4 text-foreground" />
                            </div>
                            <div>
                                <DialogTitle>Create Live Interview</DialogTitle>
                                <DialogDescription>
                                    Configure room details, select or write interview questions, then generate a room code.
                                </DialogDescription>
                            </div>
                        </div>

                        {step !== "created" && (
                            <div className="hidden items-center gap-1.5 text-xs sm:flex">
                                {(["info", "questions", "preview"] as const).map((s, idx) => (
                                    <span
                                        key={s}
                                        className={`rounded-md px-2.5 py-1 font-medium ${
                                            step === s
                                                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                                                : "bg-muted text-muted-foreground"
                                        }`}
                                    >
                                        {idx + 1}. {s === "info" ? "Details" : s === "questions" ? "Questions" : "Preview"}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </DialogHeader>

                <div
                    className={`min-h-0 flex-1 ${
                        step === "questions"
                            ? "overflow-y-auto px-5 py-3 lg:overflow-hidden"
                            : "overflow-y-auto px-6 py-5"
                    }`}
                >
                    {formError && (
                        <div
                            role="alert"
                            className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
                        >
                            {formError}
                        </div>
                    )}

                    {step === "info" && (
                        <div className="mx-auto max-w-3xl space-y-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="interview-title">
                                    Interview Title <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="interview-title"
                                    placeholder="e.g. Java Spring Boot Technical Interview - Batch 10"
                                    maxLength={200}
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="interview-desc">Description</Label>
                                <textarea
                                    id="interview-desc"
                                    className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    placeholder="Topics covered, candidate instructions, or interview rubric summary..."
                                    maxLength={2000}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                />
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="interview-start">Scheduled Start (optional)</Label>
                                    <Input
                                        id="interview-start"
                                        type="datetime-local"
                                        value={scheduledStart}
                                        onChange={(e) => {
                                            setScheduledStart(e.target.value);
                                            if (e.target.value && initialStatus === "WAITING") {
                                                setInitialStatus("SCHEDULED");
                                            }
                                        }}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="interview-end">Scheduled End (optional)</Label>
                                    <Input
                                        id="interview-end"
                                        type="datetime-local"
                                        value={scheduledEnd}
                                        onChange={(e) => setScheduledEnd(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="interview-duration">Estimated Duration (minutes, optional)</Label>
                                    <Input
                                        id="interview-duration"
                                        type="number"
                                        min="1"
                                        placeholder="e.g. 20"
                                        value={durationMinutes}
                                        onChange={(e) => setDurationMinutes(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="interview-status">Initial Room Status</Label>
                                    <select
                                        id="interview-status"
                                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none"
                                        value={initialStatus}
                                        onChange={(e) =>
                                            setInitialStatus(e.target.value as InterviewSessionStatus)
                                        }
                                    >
                                        <option value="WAITING">Open / Waiting Room Ready</option>
                                        <option value="SCHEDULED">Scheduled (opens at start time)</option>
                                        <option value="DRAFT">Draft (not open to candidates)</option>
                                    </select>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label>Room Call Mode</Label>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <label
                                        className={`flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-sm ${
                                            roomMode === "ONE_TO_ONE" ? "border-primary bg-primary/5" : ""
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="interview-room-mode"
                                            checked={roomMode === "ONE_TO_ONE"}
                                            onChange={() => setRoomMode("ONE_TO_ONE")}
                                            className="mt-1 accent-primary"
                                        />
                                        <div>
                                            <span className="font-medium">1-on-1 Queue Interview</span>
                                            <p className="text-xs text-muted-foreground">
                                                Call and interview one candidate at a time from the waiting room.
                                            </p>
                                        </div>
                                    </label>
                                    <label
                                        className={`flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-sm ${
                                            roomMode === "GROUP" ? "border-primary bg-primary/5" : ""
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="interview-room-mode"
                                            checked={roomMode === "GROUP"}
                                            onChange={() => setRoomMode("GROUP")}
                                            className="mt-1 accent-primary"
                                        />
                                        <div>
                                            <span className="font-medium">Group / Class Meeting</span>
                                            <p className="text-xs text-muted-foreground">
                                                Call multiple students or an entire Course into the same live video room.
                                            </p>
                                        </div>
                                    </label>
                                </div>
                            </div>

                            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-sm">
                                <Checkbox
                                    checked={allowQuestionNavigation}
                                    onCheckedChange={(v) => setAllowQuestionNavigation(Boolean(v))}
                                    className="mt-0.5"
                                />
                                <div>
                                    <span className="font-medium">Allow candidate to browse configured questions</span>
                                    <p className="text-xs text-muted-foreground">
                                        When unchecked, candidates only see the question currently pushed by the interviewer.
                                    </p>
                                </div>
                            </label>
                        </div>
                    )}

                    {step === "questions" && (
                        <InterviewQuestionBuilder
                            questions={draftQuestions}
                            onChange={setDraftQuestions}
                            canReadQuestionBank={canReadQuestionBank}
                        />
                    )}

                    {step === "preview" && (
                        <div className="mx-auto max-w-4xl space-y-4">
                            <div className="rounded-lg border bg-card p-4">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <h3 className="text-base font-semibold">{title.trim()}</h3>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            {description.trim() || "No description provided."}
                                        </p>
                                    </div>
                                    <Badge variant="outline">{initialStatus}</Badge>
                                </div>

                                <dl className="mt-4 grid gap-3 border-t pt-3 text-xs sm:grid-cols-3">
                                    <div>
                                        <dt className="text-muted-foreground">Scheduled Start</dt>
                                        <dd className="mt-0.5 font-medium">
                                            {scheduledStart ? formatInterviewDateTime(scheduledStart) : "Immediate / Flexible"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-muted-foreground">Scheduled End</dt>
                                        <dd className="mt-0.5 font-medium">
                                            {scheduledEnd ? formatInterviewDateTime(scheduledEnd) : "No end time"}
                                        </dd>
                                    </div>
                                    <div>
                                        <dt className="text-muted-foreground">Duration / Navigation</dt>
                                        <dd className="mt-0.5 font-medium">
                                            {durationMinutes ? `${durationMinutes} min` : "Unspecified"} ·{" "}
                                            {allowQuestionNavigation ? "Student can browse" : "Teacher-controlled"}
                                        </dd>
                                    </div>
                                </dl>
                            </div>

                            <div className="rounded-lg border bg-card p-4">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-sm font-semibold">
                                        Question Snapshots ({draftQuestions.length})
                                    </h4>
                                    <span className="text-xs text-muted-foreground">
                                        Total Weight:{" "}
                                        {draftQuestions.reduce((s, q) => s + Number(q.maxScore ?? 10), 0)} pts (Normalized to /10)
                                    </span>
                                </div>

                                {draftQuestions.length === 0 ? (
                                    <p className="mt-3 rounded-md border border-dashed p-4 text-xs text-muted-foreground">
                                        No preset questions. You can still add questions live during the interview.
                                    </p>
                                ) : (
                                    <div className="mt-3 space-y-2">
                                        {draftQuestions.map((q, idx) => (
                                            <div key={q.localId} className="rounded-md border p-3 text-xs">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="font-semibold text-muted-foreground">Q{idx + 1}</span>
                                                    <Badge variant="outline" className="text-[10px]">
                                                        {q.questionType}
                                                    </Badge>
                                                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                                        {q.sourceQuestionId ? "Question Bank snapshot" : "Custom"}
                                                    </span>
                                                    <span className="ml-auto text-muted-foreground">
                                                        Max: {q.maxScore ?? 10} pts
                                                        {q.timeLimitSeconds ? ` · ${q.timeLimitSeconds}s` : ""}
                                                    </span>
                                                </div>
                                                <p className="mt-1.5 whitespace-pre-wrap text-sm text-foreground">
                                                    {q.questionText}
                                                </p>
                                                {q.evaluationCriteria && (
                                                    <p className="mt-1 text-muted-foreground">
                                                        Criteria: {q.evaluationCriteria}
                                                    </p>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {step === "created" && createdSession && (
                        <div className="mx-auto max-w-2xl space-y-5 py-2">
                            <div className="flex items-start gap-3 rounded-lg border bg-card p-5">
                                <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-foreground" />
                                <div className="space-y-1">
                                    <h3 className="text-base font-semibold">
                                        Interview Session Created
                                    </h3>
                                    <p className="text-sm text-muted-foreground">
                                        Share the room code or join link with invited candidates. Invitations can be sent in the next phase.
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-3 rounded-lg border bg-card p-5 text-sm">
                                <div className="flex items-center justify-between border-b pb-3">
                                    <span className="text-muted-foreground">Session ID</span>
                                    <span className="font-mono font-semibold">#{createdSession.id}</span>
                                </div>
                                <div className="flex items-center justify-between border-b pb-3">
                                    <span className="text-muted-foreground">Title</span>
                                    <span className="font-medium">{createdSession.title}</span>
                                </div>
                                <div className="flex items-center justify-between gap-3 border-b pb-3">
                                    <div>
                                        <span className="block text-xs text-muted-foreground">Room Code</span>
                                        <span className="font-mono text-lg font-bold tracking-wider">
                                            {createdSession.roomCode}
                                        </span>
                                    </div>
                                    {createdSession.roomCode && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => void copyText(createdSession.roomCode!, "code")}
                                        >
                                            {copiedField === "code" ? (
                                                <Check className="mr-1.5 size-3.5" />
                                            ) : (
                                                <Copy className="mr-1.5 size-3.5" />
                                            )}
                                            Copy Code
                                        </Button>
                                    )}
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                        <span className="block text-xs text-muted-foreground">Join Link</span>
                                        {joinUrl ? (
                                            <a
                                                href={joinUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="block truncate font-mono text-xs text-primary underline underline-offset-2 hover:opacity-80"
                                            >
                                                {joinUrl}
                                            </a>
                                        ) : null}
                                    </div>
                                    {joinUrl && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => void copyText(joinUrl, "link")}
                                        >
                                            {copiedField === "link" ? (
                                                <Check className="mr-1.5 size-3.5" />
                                            ) : (
                                                <Copy className="mr-1.5 size-3.5" />
                                            )}
                                            Copy Link
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="mx-0 mb-0 shrink-0 flex-row flex-wrap items-center justify-end gap-2.5 rounded-b-xl border-t bg-muted/30 px-6 py-3">
                    {step === "info" && (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => handleClose(false)}
                            >
                                Cancel
                            </Button>
                            <Button type="button" onClick={handleNextFromInfo}>
                                Next: Questions
                                <ArrowRight className="ml-1.5 size-4" />
                            </Button>
                        </>
                    )}

                    {step === "questions" && (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setStep("info")}
                            >
                                <ArrowLeft className="mr-1.5 size-4" />
                                Back
                            </Button>
                            <Button type="button" onClick={() => setStep("preview")}>
                                Preview ({draftQuestions.length} Qs)
                                <ArrowRight className="ml-1.5 size-4" />
                            </Button>
                        </>
                    )}

                    {step === "preview" && (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={createMutation.isPending}
                                onClick={() => setStep("questions")}
                            >
                                <ArrowLeft className="mr-1.5 size-4" />
                                Back
                            </Button>
                            <Button
                                type="button"
                                disabled={createMutation.isPending}
                                onClick={handleSubmit}
                            >
                                {createMutation.isPending ? (
                                    <>
                                        <LoaderCircle className="mr-1.5 size-4 animate-spin" />
                                        Creating Interview...
                                    </>
                                ) : (
                                    "Create Interview Session"
                                )}
                            </Button>
                        </>
                    )}

                    {step === "created" && (
                        <>
                            {createdSession && onInviteClick && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        const target = createdSession;
                                        handleClose(false);
                                        onInviteClick(target);
                                    }}
                                >
                                    Invite Candidates
                                </Button>
                            )}
                            <Button type="button" onClick={() => handleClose(false)}>
                                Done
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
