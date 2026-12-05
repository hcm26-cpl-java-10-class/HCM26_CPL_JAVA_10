import axiosInstance from "@/api/axios";
import type {
  InterviewScorecard,
  InterviewScorecardRequest,
  InterviewActionItem,
  InterviewActionItemRequest,
  InterviewAvailabilitySlot,
  InterviewAvailabilitySlotRequest,
  InterviewBookingRequest,
  InterviewScheduleRequest,
  InterviewReminderPreference,
  InterviewSession,
  InterviewType,
  InterviewTypeRequest,
  InterviewUserOption,
  StudentInterview,
  RecordedInterviewScorecard,
  RecordedInterviewScorecardRequest,
} from "@/types/features/mock-interviews";

export interface RecordedInterviewInvitation {
  id: number;
  recipientName: string;
  recipientEmail: string;
  interviewTypeName: string;
  questions: string[];
  status: "INVITED" | "RECORDING" | "SUBMITTED" | "CANCELLED" | "EXPIRED";
  createdAt: string;
  startsAt: string | null;
  invitationExpiresAt: string;
  durationMinutes: number;
  violationLimit: number;
  questionScoringEnabled: boolean;
  interviewStartedAt: string | null;
  submittedAt: string | null;
  scorecardSubmittedAt: string | null;
  videoExpiresAt: string | null;
  videoAvailable: boolean;
  transcriptAvailable: boolean;
  focusViolationCount: number;
  failureReason: string | null;
  violationEvents: RecordedInterviewViolation[];
  answers: Array<{
    questionNumber: number;
    answer: string;
    submitted: boolean;
    updatedAt: string;
  }>;
  scorecardSubmitted: boolean;
  feedbackPublished: boolean;
  archived: boolean;
  emailStatus: string | null;
  reviewAllowed: boolean;
  assignedReviewerName: string | null;
  aiAnalysisStatus: "NOT_REQUESTED" | "NOT_CONSENTED" | "QUEUED" | "PROCESSING" | "RETRY_WAIT" | "COMPLETED" | "FAILED";
  aiAnalysisAttempts: number;
  aiAnalysisError: string | null;
}

export interface RecordedInterviewViolation {
  type: string;
  occurredAt: string;
  description: string;
}

export interface RecordedInterviewViolationResult {
  event: RecordedInterviewViolation;
  violationCount: number;
  shouldTerminate: boolean;
  failureReason: string | null;
}

export interface RecordedInterviewRecipientPage {
  content: InterviewUserOption[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface RecordedInterviewReviewerPage {
  content: InterviewUserOption[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface RecordedInterviewQuestionOption {
  id: number;
  content: string;
  type: "MULTIPLE_CHOICE" | "ESSAY" | "CODING";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topic: string | null;
  options: string[];
}

export interface RecordedInterviewAnalysis {
  transcripts: Array<{
    questionNumber: number;
    question: string;
    answer: string;
    speechDetected: boolean;
    reviewNote: string;
  }>;
  proposals: Array<{
    questionNumber: number;
    competencyName: string;
    score: number;
    maxScore: number;
    feedback: string;
    confidence: string;
  }>;
  overallFeedbackSuggestion: string;
  recommendationSuggestion: string;
  model: string;
  analyzedAt: string;
  focusViolationCount: number;
}

export interface RecordedInterviewTranscriptPreview {
  transcripts: Array<{
    questionNumber: number;
    question: string;
    answer: string;
    speechDetected: boolean;
    reviewNote: string;
  }>;
  model: string;
  generatedAt: string;
}

export interface RecordedInterviewPublic {
  recipientName: string;
  interviewTypeName: string;
  questions: string[];
  status: string;
  feedbackPublishedAt: string | null;
  overallPercent: number | null;
  videoAvailable: boolean;
  aiProcessingConsentGiven: boolean;
  overallFeedback: string | null;
  recommendation: string | null;
  scores: Array<{
    competencyName: string;
    score: number | null;
    weight: number;
    maxScore: number;
    feedback: string | null;
  }>;
  startsAt: string | null;
  invitationExpiresAt: string;
  durationMinutes: number;
  violationLimit: number;
  questionScoringEnabled: boolean;
  interviewStartedAt: string | null;
  interviewDeadlineAt: string | null;
  uploadedChunks: number;
  focusViolationCount: number;
  violationEvents: RecordedInterviewViolation[];
  answers: Array<{
    questionNumber: number;
    answer: string;
    submitted: boolean;
    updatedAt: string;
  }>;
  questionScores: Array<{
    questionNumber: number;
    score: number | null;
    feedback: string | null;
  }>;
  failureReason: string | null;
}

export const mockInterviewApi = {
  getTypes: async (): Promise<InterviewType[]> => {
    const response = await axiosInstance.get<InterviewType[]>("/interviews/types");
    return response.data;
  },
  reopenRecordedInterviewScorecard: async (id: number): Promise<RecordedInterviewScorecard> => {
    const response = await axiosInstance.post<RecordedInterviewScorecard>(
      `/interviews/recorded/${id}/scorecard/reopen`,
    );
    return response.data;
  },
  publishRecordedInterviewFeedbackBatch: async (invitationIds: number[]): Promise<RecordedInterviewScorecard[]> => {
    const response = await axiosInstance.post<RecordedInterviewScorecard[]>(
      "/interviews/recorded/publish-batch", { invitationIds },
    );
    return response.data;
  },
  createType: async (request: InterviewTypeRequest): Promise<InterviewType> => {
    const response = await axiosInstance.post<InterviewType>("/interviews/types", request);
    return response.data;
  },
  updateType: async (id: number, request: InterviewTypeRequest): Promise<InterviewType> => {
    const response = await axiosInstance.put<InterviewType>(`/interviews/types/${id}`, request);
    return response.data;
  },
  archiveType: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/interviews/types/${id}`);
  },
  getStudents: async (): Promise<InterviewUserOption[]> => {
    const response = await axiosInstance.get<InterviewUserOption[]>("/interviews/options/students");
    return response.data;
  },
  getInterviewers: async (): Promise<InterviewUserOption[]> => {
    const response = await axiosInstance.get<InterviewUserOption[]>("/interviews/options/interviewers");
    return response.data;
  },
  getOpenAvailability: async (): Promise<InterviewAvailabilitySlot[]> => {
    const response = await axiosInstance.get<InterviewAvailabilitySlot[]>("/interviews/availability/open");
    return response.data;
  },
  getAvailability: async (): Promise<InterviewAvailabilitySlot[]> => {
    const response = await axiosInstance.get<InterviewAvailabilitySlot[]>("/interviews/availability");
    return response.data;
  },
  createAvailability: async (request: InterviewAvailabilitySlotRequest): Promise<InterviewAvailabilitySlot> => {
    const response = await axiosInstance.post<InterviewAvailabilitySlot>("/interviews/availability", request);
    return response.data;
  },
  cancelAvailability: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/interviews/availability/${id}`);
  },
  getMyBookingRequests: async (): Promise<InterviewBookingRequest[]> => {
    const response = await axiosInstance.get<InterviewBookingRequest[]>("/interviews/booking-requests/mine");
    return response.data;
  },
  getBookingRequests: async (): Promise<InterviewBookingRequest[]> => {
    const response = await axiosInstance.get<InterviewBookingRequest[]>("/interviews/booking-requests");
    return response.data;
  },
  requestBooking: async (slotId: number): Promise<InterviewBookingRequest> => {
    const response = await axiosInstance.post<InterviewBookingRequest>(
      `/interviews/availability/${slotId}/requests`,
    );
    return response.data;
  },
  approveBooking: async (requestId: number): Promise<InterviewSession> => {
    const response = await axiosInstance.post<InterviewSession>(
      `/interviews/booking-requests/${requestId}/approve`,
    );
    return response.data;
  },
  rejectBooking: async (requestId: number): Promise<InterviewBookingRequest> => {
    const response = await axiosInstance.post<InterviewBookingRequest>(
      `/interviews/booking-requests/${requestId}/reject`,
    );
    return response.data;
  },
  withdrawBooking: async (requestId: number): Promise<InterviewBookingRequest> => {
    const response = await axiosInstance.post<InterviewBookingRequest>(
      `/interviews/booking-requests/${requestId}/withdraw`,
    );
    return response.data;
  },
  getActionItems: async (interviewId: number): Promise<InterviewActionItem[]> => {
    const response = await axiosInstance.get<InterviewActionItem[]>(
      `/interviews/sessions/${interviewId}/action-items`,
    );
    return response.data;
  },
  createActionItem: async (
    interviewId: number,
    request: InterviewActionItemRequest,
  ): Promise<InterviewActionItem> => {
    const response = await axiosInstance.post<InterviewActionItem>(
      `/interviews/sessions/${interviewId}/action-items`,
      request,
    );
    return response.data;
  },
  updateActionItemCompletion: async (
    itemId: number,
    request: { version: number; completed: boolean },
  ): Promise<InterviewActionItem> => {
    const response = await axiosInstance.put<InterviewActionItem>(
      `/interviews/action-items/${itemId}/completion`,
      request,
    );
    return response.data;
  },
  getReminderPreference: async (): Promise<InterviewReminderPreference> => {
    const response = await axiosInstance.get<InterviewReminderPreference>(
      "/interviews/reminders/preference",
    );
    return response.data;
  },
  updateReminderPreference: async (reminderHours: 0 | 1 | 24 | 48): Promise<InterviewReminderPreference> => {
    const response = await axiosInstance.put<InterviewReminderPreference>(
      "/interviews/reminders/preference",
      { reminderHours },
    );
    return response.data;
  },
  getSessions: async (): Promise<InterviewSession[]> => {
    const response = await axiosInstance.get<InterviewSession[]>("/interviews/sessions");
    return response.data;
  },
  getMySessions: async (): Promise<StudentInterview[]> => {
    const response = await axiosInstance.get<StudentInterview[]>("/interviews/sessions/mine");
    return response.data;
  },
  getMySession: async (id: number): Promise<StudentInterview> => {
    const response = await axiosInstance.get<StudentInterview>(`/interviews/sessions/mine/${id}`);
    return response.data;
  },
  schedule: async (request: InterviewScheduleRequest): Promise<InterviewSession> => {
    const response = await axiosInstance.post<InterviewSession>("/interviews/sessions", request);
    return response.data;
  },
  updateSchedule: async (id: number, request: InterviewScheduleRequest): Promise<InterviewSession> => {
    const response = await axiosInstance.put<InterviewSession>(
      `/interviews/sessions/${id}/schedule`,
      request,
    );
    return response.data;
  },
  cancel: async (id: number): Promise<InterviewSession> => {
    const response = await axiosInstance.post<InterviewSession>(`/interviews/sessions/${id}/cancel`);
    return response.data;
  },
  getScorecard: async (id: number): Promise<InterviewScorecard> => {
    const response = await axiosInstance.get<InterviewScorecard>(`/interviews/sessions/${id}/scorecard`);
    return response.data;
  },
  saveScorecard: async (id: number, request: InterviewScorecardRequest): Promise<InterviewScorecard> => {
    const response = await axiosInstance.put<InterviewScorecard>(
      `/interviews/sessions/${id}/scorecard`,
      request,
    );
    return response.data;
  },
  publishFeedback: async (id: number): Promise<InterviewScorecard> => {
    const response = await axiosInstance.post<InterviewScorecard>(`/interviews/sessions/${id}/publish`);
    return response.data;
  },
  getRecordedInterviewInvitations: async (archived = false): Promise<RecordedInterviewInvitation[]> => {
    const response = await axiosInstance.get<RecordedInterviewInvitation[]>("/interviews/recorded", {
      params: { archived },
    });
    return response.data;
  },
  getRecordedInterviewRecipients: async (
    search: string,
    page: number,
  ): Promise<RecordedInterviewRecipientPage> => {
    const response = await axiosInstance.get<RecordedInterviewRecipientPage>("/interviews/recorded/recipients", {
      params: { search: search.trim() || undefined, page, size: 50 },
    });
    return response.data;
  },
  getRecordedInterviewReviewers: async (
    search: string,
    page: number,
  ): Promise<RecordedInterviewReviewerPage> => {
    const response = await axiosInstance.get<RecordedInterviewReviewerPage>("/interviews/recorded/reviewers", {
      params: { search: search.trim() || undefined, page, size: 50 },
    });
    return response.data;
  },
  getMyRecordedInterviews: async (): Promise<RecordedInterviewInvitation[]> => {
    const response = await axiosInstance.get<RecordedInterviewInvitation[]>("/interviews/recorded/mine");
    return response.data;
  },
  getMyRecordedInterview: async (id: number): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.get<RecordedInterviewPublic>(`/interviews/recorded/mine/${id}`);
    return response.data;
  },
  consentToMyRecordedInterview: async (
    id: number,
    aiProcessingConsent = false,
  ): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.post<RecordedInterviewPublic>(`/interviews/recorded/mine/${id}/consent`, {
      recordingConsent: true,
      aiProcessingConsent,
    });
    return response.data;
  },
  previewMyRecordedInterviewTranscript: async (id: number): Promise<RecordedInterviewTranscriptPreview> => {
    const response = await axiosInstance.post<RecordedInterviewTranscriptPreview>(
      `/interviews/recorded/mine/${id}/transcript-preview`,
    );
    return response.data;
  },
  uploadMyRecordedInterviewChunk: async (id: number, index: number, blob: Blob): Promise<void> => {
    const form = new FormData();
    form.append("file", blob, `recording-${index}.webm`);
    await axiosInstance.post(`/interviews/recorded/mine/${id}/chunks/${index}`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  saveMyRecordedInterviewAnswer: async (id: number, request: {
    questionNumber: number; answer: string; submitted: boolean;
  }): Promise<void> => {
    await axiosInstance.put(`/interviews/recorded/mine/${id}/answers`, request);
  },
  saveRecordedInterviewAnswer: async (token: string, request: {
    questionNumber: number; answer: string; submitted: boolean;
  }): Promise<void> => {
    await axiosInstance.put(`/public/interviews/recorded/${token}/answers`, request);
  },
  recordMyRecordedInterviewViolation: async (id: number, type: string): Promise<RecordedInterviewViolationResult> => {
    const response = await axiosInstance.post<RecordedInterviewViolationResult>(
      `/interviews/recorded/mine/${id}/violations`, { type },
    );
    return response.data;
  },
  recordRecordedInterviewViolation: async (token: string, type: string): Promise<RecordedInterviewViolationResult> => {
    const response = await axiosInstance.post<RecordedInterviewViolationResult>(
      `/public/interviews/recorded/${token}/violations`, { type },
    );
    return response.data;
  },
  submitMyRecordedInterview: async (
    id: number, focusViolationCount: number, terminatedForViolation = false,
  ): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.post<RecordedInterviewPublic>(`/interviews/recorded/mine/${id}/submit`, {
      focusViolationCount,
      terminatedForViolation,
    });
    return response.data;
  },
  createRecordedInterviewInvitations: async (request: {
    interviewTypeId: number;
    recipients: Array<{ userId?: number; email?: string; name?: string }>;
  }): Promise<RecordedInterviewInvitation[]> => {
    const response = await axiosInstance.post<RecordedInterviewInvitation[]>("/interviews/recorded", request);
    return response.data;
  },
  searchRecordedInterviewQuestionLibrary: async (search: string): Promise<RecordedInterviewQuestionOption[]> => {
    const response = await axiosInstance.get<RecordedInterviewQuestionOption[]>(
      "/interviews/recorded/question-library",
      { params: search.trim() ? { search: search.trim() } : undefined },
    );
    return response.data;
  },
  createQuestionBasedRecordedInterviewInvitations: async (request: {
    title: string;
    startsAt: string;
    expiresAt: string;
    durationMinutes: number;
    violationLimit: number;
    questions: Array<{ questionBankId?: number; prompt?: string }>;
    recipients: Array<{ userId?: number; email?: string; name?: string }>;
    reviewerUserId?: number;
  }): Promise<RecordedInterviewInvitation[]> => {
    const response = await axiosInstance.post<RecordedInterviewInvitation[]>(
      "/interviews/recorded/invitations",
      request,
    );
    return response.data;
  },
  cancelRecordedInterviewInvitation: async (id: number): Promise<void> => {
    await axiosInstance.post(`/interviews/recorded/${id}/cancel`);
  },
  archiveRecordedInterviewInvitation: async (id: number): Promise<void> => {
    await axiosInstance.post(`/interviews/recorded/${id}/archive`);
  },
  restoreRecordedInterviewInvitation: async (id: number): Promise<void> => {
    await axiosInstance.post(`/interviews/recorded/${id}/restore`);
  },
  getRecordedInterviewVideo: async (id: number): Promise<Blob> => {
    const response = await axiosInstance.get(`/interviews/recorded/${id}/video`, { responseType: "blob" });
    return response.data as Blob;
  },
  deleteRecordedInterviewVideo: async (id: number): Promise<void> => {
    await axiosInstance.delete(`/interviews/recorded/${id}/video`);
  },
  getRecordedInterviewScorecard: async (id: number): Promise<RecordedInterviewScorecard> => {
    const response = await axiosInstance.get<RecordedInterviewScorecard>(`/interviews/recorded/${id}/scorecard`);
    return response.data;
  },
  getRecordedInterviewAnalysis: async (id: number): Promise<RecordedInterviewAnalysis> => {
    const response = await axiosInstance.get<RecordedInterviewAnalysis>(`/interviews/recorded/${id}/analysis`);
    return response.data;
  },
  analyzeRecordedInterview: async (id: number): Promise<RecordedInterviewInvitation> => {
    const response = await axiosInstance.post<RecordedInterviewInvitation>(`/interviews/recorded/${id}/analyze`);
    return response.data;
  },
  saveRecordedInterviewScorecard: async (
    id: number,
    request: RecordedInterviewScorecardRequest,
  ): Promise<RecordedInterviewScorecard> => {
    const response = await axiosInstance.put<RecordedInterviewScorecard>(
      `/interviews/recorded/${id}/scorecard`, request,
    );
    return response.data;
  },
  publishRecordedInterviewFeedback: async (id: number): Promise<RecordedInterviewScorecard> => {
    const response = await axiosInstance.post<RecordedInterviewScorecard>(`/interviews/recorded/${id}/publish`);
    return response.data;
  },
  getPublicRecordedInterview: async (token: string): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.get<RecordedInterviewPublic>(`/public/interviews/recorded/${token}`);
    return response.data;
  },
  consentToRecordedInterview: async (
    token: string,
    aiProcessingConsent = false,
  ): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.post<RecordedInterviewPublic>(`/public/interviews/recorded/${token}/consent`, {
      recordingConsent: true,
      aiProcessingConsent,
    });
    return response.data;
  },
  previewRecordedInterviewTranscript: async (token: string): Promise<RecordedInterviewTranscriptPreview> => {
    const response = await axiosInstance.post<RecordedInterviewTranscriptPreview>(
      `/public/interviews/recorded/${token}/transcript-preview`,
    );
    return response.data;
  },
  uploadRecordedInterviewChunk: async (token: string, index: number, blob: Blob): Promise<void> => {
    const form = new FormData();
    form.append("file", blob, `recording-${index}.webm`);
    await axiosInstance.post(`/public/interviews/recorded/${token}/chunks/${index}`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  submitRecordedInterview: async (
    token: string, focusViolationCount: number, terminatedForViolation = false,
  ): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.post<RecordedInterviewPublic>(`/public/interviews/recorded/${token}/submit`, {
      focusViolationCount,
      terminatedForViolation,
    });
    return response.data;
  },
};
