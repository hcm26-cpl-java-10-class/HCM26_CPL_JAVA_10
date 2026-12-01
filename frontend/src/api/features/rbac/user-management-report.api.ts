import axiosInstance from "@/api/axios";

export interface UserManagementReport {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
  roleDistribution: Array<{ name: string; count: number }>;
  departmentDistribution: Array<{ name: string; count: number }>;
  monthlyRegistrations: Array<{ month: string; count: number }>;
}

export interface UserManagementAiReport {
  summary: string;
  highlights: string[];
  recommendations: string[];
}

export const userManagementReportApi = {
  get: async (): Promise<UserManagementReport> => {
    const response = await axiosInstance.get<UserManagementReport>("/user-management-report");
    return response.data;
  },

  analyze: async (): Promise<UserManagementAiReport> => {
    const response = await axiosInstance.post<UserManagementAiReport>(
      "/user-management-report/ai-analysis",
      {},
      { timeout: 90_000 },
    );
    return response.data;
  },
};
