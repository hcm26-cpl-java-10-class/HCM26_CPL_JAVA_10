export type InterviewSessionStatus =
    | "DRAFT"
    | "SCHEDULED"
    | "WAITING"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "CANCELLED";

export type InterviewRoomMode = "ONE_TO_ONE" | "GROUP";

export type InterviewAnswerStatus = "DRAFT" | "SUBMITTED";

export type InterviewEvaluationStatus = "PENDING" | "GRADED" | "SKIPPED";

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
    roomMode?: InterviewRoomMode;
}

export interface UpdateInterviewSessionRequest {
    title?: string;
    description?: string;
    scheduledStart?: string;
    scheduledEnd?: string;
    durationMinutes?: number;
    allowQuestionNavigation?: boolean;
    status?: InterviewSessionStatus;
    roomMode?: InterviewRoomMode;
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
    roomMode?: InterviewRoomMode;
    archived?: boolean;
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
    roomMode?: InterviewRoomMode;
    archived?: boolean;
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
    roomMode?: InterviewRoomMode;
    participantId: number;
    participantStatus: InterviewParticipantStatus;
    queueOrder: number;
    allowQuestionNavigation: boolean;
    activeQuestionId?: number | null;
    questions: InterviewSessionQuestionDTO[];
}

export interface JoinInterviewByCodeRequest {
    roomCode: string;
}

export type InterviewInvitationSource = "EMAIL" | "USER" | "COURSE" | "DEPARTMENT";

export type InterviewBatchInviteOutcome =
    | "INVITED"
    | "SKIPPED"
    | "EMAIL_NOT_REGISTERED"
    | "FAILED";

export interface InterviewInvitationDTO {
    id: number;
    sessionId: number;
    sessionTitle: string;
    sessionDescription: string | null;
    ownerName: string;
    sessionStatus: InterviewSessionStatus;
    roomCode: string | null;
    joinPath: string | null;
    scheduledStart: string | null;
    scheduledEnd: string | null;
    durationMinutes: number | null;
    studentId: number | null;
    studentName: string;
    studentEmail: string;
    status: InterviewInvitationStatus;
    invitationSource: InterviewInvitationSource;
    sourceCourseId: number | null;
    sourceDepartmentId: number | null;
    note: string | null;
    sentAt: string | null;
    acceptedAt: string | null;
    rejectedAt: string | null;
    revokedAt: string | null;
    revokedReason: string | null;
    expiresAt: string | null;
    createdAt: string | null;
}

export interface InterviewInviteEmailsRequest {
    emails: string[];
    note?: string;
    expiresAt?: string;
}

export interface InterviewInviteUsersRequest {
    userIds: number[];
    note?: string;
    expiresAt?: string;
}

export interface InterviewInviteGroupRequest {
    targetId: number;
    userIds?: number[];
    note?: string;
    expiresAt?: string;
}

export interface InterviewBatchInviteItemDTO {
    email: string | null;
    userId: number | null;
    fullName: string | null;
    invitationId: number | null;
    status: InterviewBatchInviteOutcome;
    reason: string;
}

export interface InterviewBatchInviteResponseDTO {
    totalRequested: number;
    invitedCount: number;
    skippedCount: number;
    notRegisteredCount: number;
    failedCount: number;
    items: InterviewBatchInviteItemDTO[];
}

export interface InterviewParticipantDTO {
    id: number;
    sessionId: number;
    studentId: number | null;
    studentName: string;
    studentEmail: string | null;
    status: InterviewParticipantStatus;
    queueOrder: number;
    joinedAt: string | null;
    calledAt: string | null;
    startedAt: string | null;
    completedAt: string | null;
}

export interface InterviewRoomStateDTO {
    sessionId: number;
    title: string;
    description: string | null;
    ownerName: string;
    roomCode: string | null;
    joinPath: string | null;
    sessionStatus: InterviewSessionStatus;
    roomMode?: InterviewRoomMode;
    isOwner: boolean;
    allowQuestionNavigation: boolean;
    activeQuestionId?: number | null;
    pushedQuestionIds?: number[];
    activeParticipant: InterviewParticipantDTO | null;
    activeParticipants?: InterviewParticipantDTO[];
    myParticipant: InterviewParticipantDTO | null;
    participants: InterviewParticipantDTO[];
}

export interface InterviewQuestionEvaluationItemDTO {
    questionId: number;
    sourceQuestionId: number | null;
    questionText: string;
    questionType: string;
    topic: string | null;
    evaluationCriteria: string | null;
    timeLimitSeconds: number | null;
    maxScore: number;
    displayOrder: number;
    evaluationId: number | null;
    answerText: string | null;
    answerStatus: InterviewAnswerStatus | null;
    answeredAt: string | null;
    score: number | null;
    feedback: string | null;
    evaluationStatus: InterviewEvaluationStatus;
    gradedAt: string | null;
}

export interface ParticipantEvaluationSummaryDTO {
    sessionId: number;
    sessionTitle: string;
    participantId: number;
    studentId: number | null;
    studentName: string;
    studentEmail: string | null;
    participantStatus: InterviewParticipantStatus;
    allowQuestionNavigation: boolean;
    activeQuestionId: number | null;
    pushedQuestionIds?: number[];
    totalScore: number | null;
    rawEarnedScore: number | null;
    rawMaxScore: number | null;
    overallFeedback: string | null;
    evaluatedAt: string | null;
    items: InterviewQuestionEvaluationItemDTO[];
}

export interface SaveInterviewAnswerRequest {
    answerText: string;
    answerStatus: InterviewAnswerStatus;
}

export interface EvaluateInterviewQuestionRequest {
    score?: number | null;
    feedback?: string;
    evaluationStatus?: InterviewEvaluationStatus;
}

export interface SaveOverallEvaluationRequest {
    overallFeedback: string;
}

export interface InterviewRoomMessageDTO {
    id: number;
    sessionId: number;
    senderId: number | null;
    senderName: string;
    senderRole: "HOST" | "PARTICIPANT" | string;
    fromMe: boolean;
    messageText: string;
    sentAt: string;
}

export interface SendInterviewRoomMessageRequest {
    messageText: string;
}

