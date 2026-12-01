import axiosInstance from "@/api/axios";

export interface UserAnomalyCandidate {
  userId: number;
  email: string;
  fullName: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  riskScore: number;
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
  triggeredRule: "15_MINUTES" | "24_HOURS" | "7_DAYS" | "SUCCESS_AFTER_FAILURES" | null;
  triggeredAt: string | null;
  successesLast24Hours: number;
  eventsLast30Days: number;
  lastActivityAt: string;
  reviewed: boolean;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewOutcome: "REAL_THREAT" | "FALSE_ALARM" | null;
  reviewNote: string | null;
  signals: string[];
  alertId: number;
}

export interface UserAnomalyThresholds {
  failures15Minutes: number;
  failures24Hours: number;
  failures7Days: number;
  successAfterFailuresWindowMinutes: number;
}

export interface UserAnomalyRiskScoring {
  failure15MinutesPoints: number;
  failure24HoursPoints: number;
  failure7DaysPoints: number;
  multipleThresholdsBonusPoints: number;
  successAfterFailuresPoints: number;
  adminPrivilegePoints: number;
  outsideHoursPoints: number;
  mediumSeverityScore: number;
  highSeverityScore: number;
  outsideHoursEnabled: boolean;
  businessHoursStart: number;
  businessHoursEnd: number;
  timeZone: string;
}

export interface UserAnomalyReviewStats {
  realThreatLast30Days: number;
  falseAlarmLast30Days: number;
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
  riskScoring: UserAnomalyRiskScoring;
  reviewStats: UserAnomalyReviewStats;
  candidates: UserAnomalyCandidate[];
  aiAnalysis: UserAnomalyAiAnalysis | null;
}

export interface LockedAccount {
  userId: number;
  email: string;
  fullName: string;
  lockStatus: "ADMIN" | "TEMPORARY" | "LOGIN_PROTECTION" | "LOCKED_UNKNOWN";
  lockedUntil: string | null;
  requiresAdminUnlock: boolean;
}

export interface LockedAccountPage {
  content: LockedAccount[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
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
  outcome: "REAL_THREAT" | "FALSE_ALARM";
  note: string | null;
}

export type SessionSecurityEventType = "REFRESH_TOKEN_REUSE" | "UNKNOWN_DEVICE_SENSITIVE_ACTION";
export type SessionSecuritySeverity = "LOW" | "MEDIUM" | "HIGH";
export type SessionSecurityReviewOutcome = "REAL_THREAT" | "FALSE_ALARM";

export interface SessionSecurityEvent {
  id: number;
  userId: number;
  email: string | null;
  fullName: string;
  sessionId: string | null;
  type: SessionSecurityEventType;
  severity: SessionSecuritySeverity;
  ipAddress: string | null;
  userAgent: string | null;
  deviceId: string | null;
  detail: string | null;
  createdAt: string;
  reviewed: boolean;
  reviewOutcome: SessionSecurityReviewOutcome | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export interface SessionSecurityEventPage {
  content: SessionSecurityEvent[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface SessionSecurityEventFilters {
  type?: SessionSecurityEventType;
  severity?: SessionSecuritySeverity;
  userId?: number;
  reviewed?: boolean;
  page?: number;
  size?: number;
}

export const userAnomalyDetectionApi = {
  detect: async (): Promise<UserAnomalyDetection> => {
    const response = await axiosInstance.get<UserAnomalyDetection>("/ai-abnormal-user-detection");
    return response.data;
  },

  getLockedAccounts: async (
    page = 0,
    size = 10,
    filters: {
      requiresAdminUnlock?: boolean;
      loginProtectionRequiresAdminUnlock?: boolean;
      search?: string;
    } = {},
  ): Promise<LockedAccountPage> => {
    const response = await axiosInstance.get<LockedAccountPage>(
      "/ai-abnormal-user-detection/locked-accounts",
      { params: { page, size, ...filters } },
    );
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

  markReviewed: async (
    userId: number,
    review: { outcome: "REAL_THREAT" | "FALSE_ALARM"; note?: string },
  ): Promise<UserAnomalyReview> => {
    const response = await axiosInstance.post<UserAnomalyReview>(
      `/ai-abnormal-user-detection/${userId}/review`,
      review,
    );
    return response.data;
  },

  getSessionSecurityEvents: async (filters: SessionSecurityEventFilters): Promise<SessionSecurityEventPage> => {
    const response = await axiosInstance.get<SessionSecurityEventPage>(
      "/ai-abnormal-user-detection/session-events",
      { params: filters },
    );
    return response.data;
  },

  getMyPendingSessionSecurityEvents: async (page = 0, size = 20): Promise<SessionSecurityEventPage> => {
    const response = await axiosInstance.get<SessionSecurityEventPage>(
      "/session-security/my-events",
      { params: { page, size } },
    );
    return response.data;
  },

  reviewSessionSecurityEvent: async (
    eventId: number,
    review: { outcome: SessionSecurityReviewOutcome; note?: string },
  ): Promise<SessionSecurityEvent> => {
    const response = await axiosInstance.post<SessionSecurityEvent>(
      `/ai-abnormal-user-detection/session-events/${eventId}/review`,
      review,
    );
    return response.data;
  },

  trustCurrentDevice: async (): Promise<void> => {
    await axiosInstance.post("/session-security/devices/trust");
  },
};
