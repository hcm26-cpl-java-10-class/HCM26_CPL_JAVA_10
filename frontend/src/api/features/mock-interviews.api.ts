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
  status: "INVITED" | "RECORDING" | "SUBMITTED" | "EXPIRED";
  createdAt: string;
  submittedAt: string | null;
  videoExpiresAt: string | null;
  videoAvailable: boolean;
  scorecardSubmitted: boolean;
  feedbackPublished: boolean;
  emailStatus: string | null;
}

export interface RecordedInterviewPublic {
  recipientName: string;
  interviewTypeName: string;
  questions: string[];
  status: string;
  feedbackPublishedAt: string | null;
  videoAvailable: boolean;
  overallFeedback: string | null;
  recommendation: string | null;
  scores: Array<{
    competencyName: string;
    score: number | null;
    weight: number;
    maxScore: number;
    feedback: string | null;
  }>;
}

export const mockInterviewApi = {
  getTypes: async (): Promise<InterviewType[]> => {
    const response = await axiosInstance.get<InterviewType[]>("/interviews/types");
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
  getRecordedInterviewInvitations: async (): Promise<RecordedInterviewInvitation[]> => {
    const response = await axiosInstance.get<RecordedInterviewInvitation[]>("/interviews/recorded");
    return response.data;
  },
  getRecordedInterviewRecipients: async (): Promise<InterviewUserOption[]> => {
    const response = await axiosInstance.get<InterviewUserOption[]>("/interviews/recorded/recipients");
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
  consentToMyRecordedInterview: async (id: number): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.post<RecordedInterviewPublic>(`/interviews/recorded/mine/${id}/consent`);
    return response.data;
  },
  uploadMyRecordedInterviewChunk: async (id: number, index: number, blob: Blob): Promise<void> => {
    const form = new FormData();
    form.append("file", blob, `recording-${index}.webm`);
    await axiosInstance.post(`/interviews/recorded/mine/${id}/chunks/${index}`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  submitMyRecordedInterview: async (id: number): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.post<RecordedInterviewPublic>(`/interviews/recorded/mine/${id}/submit`);
    return response.data;
  },
  createRecordedInterviewInvitations: async (request: {
    interviewTypeId: number;
    recipients: Array<{ userId?: number; email?: string; name?: string }>;
  }): Promise<RecordedInterviewInvitation[]> => {
    const response = await axiosInstance.post<RecordedInterviewInvitation[]>("/interviews/recorded", request);
    return response.data;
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
  consentToRecordedInterview: async (token: string): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.post<RecordedInterviewPublic>(`/public/interviews/recorded/${token}/consent`);
    return response.data;
  },
  uploadRecordedInterviewChunk: async (token: string, index: number, blob: Blob): Promise<void> => {
    const form = new FormData();
    form.append("file", blob, `recording-${index}.webm`);
    await axiosInstance.post(`/public/interviews/recorded/${token}/chunks/${index}`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  submitRecordedInterview: async (token: string): Promise<RecordedInterviewPublic> => {
    const response = await axiosInstance.post<RecordedInterviewPublic>(`/public/interviews/recorded/${token}/submit`);
    return response.data;
  },
};
