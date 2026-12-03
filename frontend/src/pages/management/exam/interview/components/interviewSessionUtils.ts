import type {
    InterviewInvitationStatus,
    InterviewParticipantStatus,
    InterviewSessionQuestionInput,
    InterviewSessionStatus,
} from "@/types/features/interview-session";
import type { QuestionDTO } from "@/types/features/exam";

export interface DraftInterviewQuestion extends InterviewSessionQuestionInput {
    localId: string;
    sourceOriginalType?: string | null;
}

export const SESSION_STATUS_META: Record<
    InterviewSessionStatus,
    { label: string; badgeClass: string }
> = {
    DRAFT: {
        label: "Draft",
        badgeClass: "border border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
    },
    SCHEDULED: {
        label: "Scheduled",
        badgeClass: "border border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
    },
    WAITING: {
        label: "Open / Waiting",
        badgeClass: "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900",
    },
    IN_PROGRESS: {
        label: "In Progress",
        badgeClass: "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900",
    },
    COMPLETED: {
        label: "Completed",
        badgeClass: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200",
    },
    CANCELLED: {
        label: "Cancelled",
        badgeClass: "bg-slate-100 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-400",
    },
};

export const INVITATION_STATUS_LABEL: Record<InterviewInvitationStatus, string> = {
    PENDING: "Pending acceptance",
    ACCEPTED: "Accepted",
    REJECTED: "Declined",
    REVOKED: "Revoked",
    EXPIRED: "Expired",
    COMPLETED: "Completed",
};

export const PARTICIPANT_STATUS_LABEL: Record<InterviewParticipantStatus, string> = {
    WAITING: "Waiting room",
    CALLED: "Called",
    IN_INTERVIEW: "In interview",
    COMPLETED: "Completed",
    SKIPPED: "Skipped",
    CANCELLED: "Cancelled",
};

/**
 * Extracts a normalized room code from either a raw code (e.g. "ABCD2345")
 * or a full/relative join link (e.g. "http://localhost:5173/interviews/join?code=ABCD2345").
 */
export function extractRoomCodeInput(rawInput: string): string {
    const trimmed = rawInput.trim();
    if (!trimmed) return "";
    try {
        if (trimmed.includes("code=")) {
            const url = trimmed.startsWith("http")
                ? new URL(trimmed)
                : new URL(trimmed, "http://localhost");
            const codeParam = url.searchParams.get("code");
            if (codeParam) {
                return codeParam.trim().toUpperCase();
            }
        }
    } catch {
        // Fallback to raw extraction below.
    }
    return trimmed.toUpperCase();
}

export function buildAbsoluteJoinUrl(joinPathOrCode: string | null | undefined): string {
    if (!joinPathOrCode) return "";
    const origin =
        typeof window !== "undefined" && window.location?.origin
            ? window.location.origin
            : "";
    if (joinPathOrCode.startsWith("/")) {
        return `${origin}${joinPathOrCode}`;
    }
    return `${origin}/interviews/join?code=${encodeURIComponent(joinPathOrCode)}`;
}

export function formatInterviewDateTime(value?: string | null): string {
    if (!value) return "Flexible";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return d.toLocaleString();
}

/**
 * Approved conversion rule: MULTIPLE_CHOICE questions from Question Bank become ORAL
 * with only a text snapshot (no MCQ choices copied).
 */
export function bankQuestionToDraft(q: QuestionDTO): DraftInterviewQuestion {
    const mappedType =
        q.type === "MULTIPLE_CHOICE" ? "ORAL" : q.type;
    return {
        localId: `bank-${q.id}`,
        sourceQuestionId: q.id,
        sourceOriginalType: q.type,
        questionText: q.content,
        questionType: mappedType,
        topic: q.topic ?? undefined,
        maxScore: q.points && q.points > 0 ? q.points : 10,
    };
}
