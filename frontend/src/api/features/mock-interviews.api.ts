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
} from "@/types/features/mock-interviews";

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
};
