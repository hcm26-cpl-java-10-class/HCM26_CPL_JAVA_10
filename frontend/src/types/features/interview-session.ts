export type InterviewSessionStatus =
    | "DRAFT"
    | "SCHEDULED"
    | "WAITING"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "CANCELLED";

export type InterviewParticipantStatus =
    | "WAITING"
    | "CALLED"
    | "IN_INTERVIEW"
    | "COMPLETED"
    | "SKIPPED"
    | "CANCELLED";

export type InterviewInvitationStatus =
    | "PENDING"
    | "ACCEPTED"
    | "REJECTED"
    | "REVOKED"
    | "EXPIRED"
    | "COMPLETED";

export type InterviewQuestionType = "ORAL" | "ESSAY" | "CODING";

export interface InterviewSessionQuestionInput {
    sourceQuestionId?: number | null;
    questionText?: string;
    questionType?: InterviewQuestionType | string;
    topic?: string;
    evaluationCriteria?: string;
    timeLimitSeconds?: number | null;
    maxScore?: number | null;
}

export interface CreateInterviewSessionRequest {
    title: string;
    description?: string;
    scheduledStart?: string;
    scheduledEnd?: string;
    durationMinutes?: number;
    allowQuestionNavigation?: boolean;
    initialStatus?: InterviewSessionStatus;
    initialQuestions?: InterviewSessionQuestionInput[];
}

export interface UpdateInterviewSessionRequest {
    title?: string;
    description?: string;
    scheduledStart?: string;
    scheduledEnd?: string;
    durationMinutes?: number;
    allowQuestionNavigation?: boolean;
    status?: InterviewSessionStatus;
}

export interface InterviewSessionQuestionDTO {
    id: number;
    sessionId: number;
    sourceQuestionId: number | null;
    questionText: string;
    questionType: string;
    topic: string | null;
    evaluationCriteria: string | null;
    timeLimitSeconds: number | null;
    maxScore: number;
    displayOrder: number;
}

export interface InterviewSessionDTO {
    id: number;
    title: string;
    description: string | null;
    ownerId: number | null;
    ownerName: string;
    ownerEmail: string | null;
    roomCode: string | null;
    joinPath: string | null;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    durationMinutes: number | null;
    status: InterviewSessionStatus;
    allowQuestionNavigation: boolean;
    questionCount: number;
    participantCount: number;
    invitationCount: number;
    createdAt: string | null;
    updatedAt: string | null;
    questions: InterviewSessionQuestionDTO[];
}

export interface InterviewSessionSummaryDTO {
    id: number;
    title: string;
    description: string | null;
    ownerId: number | null;
    ownerName: string;
    roomCode: string | null;
    joinPath: string | null;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    durationMinutes: number | null;
    status: InterviewSessionStatus;
    questionCount: number;
    participantCount: number;
    invitationCount: number;
    myInvitationStatus: InterviewInvitationStatus | null;
    myParticipantStatus: InterviewParticipantStatus | null;
    createdAt: string | null;
}

export interface InterviewJoinResolveDTO {
    sessionId: number | null;
    title: string | null;
    description: string | null;
    ownerName: string | null;
    roomCode: string | null;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    sessionStatus: InterviewSessionStatus | null;
    isOwner: boolean;
    canJoin: boolean;
    denyReason: string | null;
    denyMessage: string | null;
    myInvitationStatus: InterviewInvitationStatus | null;
    myParticipantStatus: InterviewParticipantStatus | null;
    participantId: number | null;
}

export interface InterviewJoinResponseDTO {
    sessionId: number;
    title: string;
    ownerName: string;
    roomCode: string;
    sessionStatus: InterviewSessionStatus;
    participantId: number;
    participantStatus: InterviewParticipantStatus;
    queueOrder: number;
    allowQuestionNavigation: boolean;
    questions: InterviewSessionQuestionDTO[];
}

export interface JoinInterviewByCodeRequest {
    roomCode: string;
}
