import axiosInstance from "@/api/axios";
import type {
  BulkReminderRequest,
  BulkReminderResponse,
  ForecastAiInsightResponse,
  ForecastHorizonDays,
  ForecastOverviewResponse,
  ForecastReminderResponse,
  LearnerPredictionDetailResponse,
  LearnerPredictionPageResponse,
  LearnerPredictionQueryParams,
  PredictionHistoryPoint,
  RefreshForecastResponse,
} from "@/types/features/demo/certificate-forecast";

const path = "/certificates/forecast";

export const certificateForecastApi = {
  getOverview: async (
    horizonDays: ForecastHorizonDays = 30,
    courseId?: number
  ): Promise<ForecastOverviewResponse> => {
    const params: Record<string, unknown> = { horizonDays };
    if (courseId !== undefined) {
      params.courseId = courseId;
    }
    const response = await axiosInstance.get<ForecastOverviewResponse>(
      `${path}/overview`,
      { params }
    );
    return response.data;
  },

  getLearners: async (
    query: LearnerPredictionQueryParams = {}
  ): Promise<LearnerPredictionPageResponse> => {
    const params: Record<string, unknown> = {
      page: query.page ?? 0,
      size: query.size ?? 10,
      sortBy: query.sortBy ?? "risk",
      sortDir: query.sortDir ?? "desc",
    };
    if (query.courseId !== undefined) params.courseId = query.courseId;
    if (query.search && query.search.trim()) params.search = query.search.trim();
    if (query.riskLevel) params.riskLevel = query.riskLevel;

    const response = await axiosInstance.get<LearnerPredictionPageResponse>(
      `${path}/learners`,
      { params }
    );
    return response.data;
  },

  getLearnerDetail: async (
    enrollmentId: number
  ): Promise<LearnerPredictionDetailResponse> => {
    const response =
      await axiosInstance.get<LearnerPredictionDetailResponse>(
        `${path}/learners/${enrollmentId}`
      );
    return response.data;
  },

  getLearnerHistory: async (
    enrollmentId: number
  ): Promise<PredictionHistoryPoint[]> => {
    const response = await axiosInstance.get<PredictionHistoryPoint[]>(
      `${path}/learners/${enrollmentId}/history`
    );
    return response.data;
  },

  getAiInsights: async (
    enrollmentId: number
  ): Promise<ForecastAiInsightResponse> => {
    const response = await axiosInstance.get<ForecastAiInsightResponse>(
      `${path}/learners/${enrollmentId}/ai-insights`
    );
    return response.data;
  },

  refresh: async (courseId?: number): Promise<RefreshForecastResponse> => {
    const params: Record<string, unknown> = {};
    if (courseId !== undefined) params.courseId = courseId;
    const response = await axiosInstance.post<RefreshForecastResponse>(
      `${path}/refresh`,
      null,
      { params }
    );
    return response.data;
  },

  sendReminder: async (
    enrollmentId: number,
    message?: string
  ): Promise<ForecastReminderResponse> => {
    const response = await axiosInstance.post<ForecastReminderResponse>(
      `${path}/learners/${enrollmentId}/remind`,
      message ? { message } : {}
    );
    return response.data;
  },

  sendBulkReminders: async (
    request: BulkReminderRequest = {}
  ): Promise<BulkReminderResponse> => {
    const response = await axiosInstance.post<BulkReminderResponse>(
      `${path}/remind-bulk`,
      request
    );
    return response.data;
  },

  exportLearnersCsv: async (
    query: LearnerPredictionQueryParams = {}
  ): Promise<{ data: Blob; headers: Record<string, string> }> => {
    const params: Record<string, unknown> = {
      sortBy: query.sortBy ?? "risk",
      sortDir: query.sortDir ?? "desc",
    };
    if (query.courseId !== undefined) params.courseId = query.courseId;
    if (query.search && query.search.trim()) params.search = query.search.trim();
    if (query.riskLevel) params.riskLevel = query.riskLevel;

    const response = await axiosInstance.get<Blob>(`${path}/learners/export`, {
      params,
      responseType: "blob",
    });
    return {
      data: response.data,
      headers: response.headers as Record<string, string>,
    };
  },
};
