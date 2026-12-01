import axiosInstance from "@/api/axios";

export interface UserAnomalyCandidate {
  userId: number;
  email: string;
  fullName: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  accountLocked: boolean;
  accountLockStatus: "ADMIN" | "TEMPORARY" | "LOGIN_PROTECTION" | "LOCKED_UNKNOWN" | "UNLOCKED";
  loginLockoutCount: number;
  lockoutsLast30Days: number;
  canResetPassword: boolean;
  peakFailed15Minutes: number;
  peakFailed24Hours: number;
  peakFailed7Days: number;
  currentFailuresLast15Minutes: number;
  currentFailuresLast24Hours: number;
  currentFailuresLast7Days: number;
  triggeredRule: "15_MINUTES" | "24_HOURS" | "7_DAYS" | null;
  triggeredAt: string | null;
  successesLast24Hours: number;
  eventsLast30Days: number;
  lastActivityAt: string;
  reviewed: boolean;
  reviewedAt: string | null;
  reviewedBy: string | null;
  signals: string[];
  alertId: number;
}

export interface UserAnomalyThresholds {
  failures15Minutes: number;
  failures24Hours: number;
  failures7Days: number;
}

export interface UserAnomalyAiAnalysis {
  summary: string;
  highlights: string[];
  recommendations: string[];
}

export interface UserAnomalyDetection {
  analyzedAt: string;
  lookbackDays: number;
  observedAccounts: number;
  totalLockoutsLast30Days: number;
  currentlyLockedAccounts: number;
  flaggedAccounts: number;
  thresholds: UserAnomalyThresholds;
  candidates: UserAnomalyCandidate[];
  aiAnalysis: UserAnomalyAiAnalysis | null;
}

export interface LoginActivityTimeline {
  events: Array<{
    id: number;
    occurredAt: string;
    outcome: "SUCCESS" | "FAILURE";
  }>;
  page: number;
  size: number;
  totalEvents: number;
  totalPages: number;
}

export interface UserAnomalyReview {
  userId: number;
  reviewedAt: string;
  reviewedThrough: string;
  reviewedBy: string;
}

export const userAnomalyDetectionApi = {
  detect: async (): Promise<UserAnomalyDetection> => {
    const response = await axiosInstance.get<UserAnomalyDetection>("/ai-abnormal-user-detection");
    return response.data;
  },

  analyze: async (): Promise<UserAnomalyDetection> => {
    const response = await axiosInstance.post<UserAnomalyDetection>(
      "/ai-abnormal-user-detection/ai-analysis",
      {},
      { timeout: 90_000 },
    );
    return response.data;
  },

  getActivity: async (userId: number, page = 0, size = 20): Promise<LoginActivityTimeline> => {
    const response = await axiosInstance.get<LoginActivityTimeline>(
      `/ai-abnormal-user-detection/${userId}/activity`,
      { params: { page, size } },
    );
    return response.data;
  },

  markReviewed: async (userId: number): Promise<UserAnomalyReview> => {
    const response = await axiosInstance.post<UserAnomalyReview>(
      `/ai-abnormal-user-detection/${userId}/review`,
    );
    return response.data;
  },
};
