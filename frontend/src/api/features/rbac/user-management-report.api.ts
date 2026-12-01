import axiosInstance from "@/api/axios";

export interface UserManagementReportFilters {
  fromDate?: string;
  toDate?: string;
  roleId?: number;
  departmentId?: number;
  withoutDepartment?: boolean;
  status?: string;
  activityStatus?: "NEVER_LOGGED_IN" | "INACTIVE_90_DAYS";
  search?: string;
  page: number;
  size: number;
  sortBy: string;
  sortDirection: "ASC" | "DESC";
}

export interface UserManagementReport {
  totalUsers: number;
  newUsersInPeriod: number;
  activeUsers: number;
  inactiveUsers: number;
  lockedUsers: number;
  usersWithoutDepartment: number;
  neverLoggedInUsers: number;
  inactiveOver90DaysUsers: number;
  previousNewUsersInPeriod: number;
  roleDistribution: Array<{ id: number | null; name: string; count: number }>;
  departmentDistribution: Array<{ id: number | null; name: string; count: number }>;
  monthlyRegistrations: Array<{ month: string; count: number }>;
  roles: Array<{ id: number; name: string }>;
  departments: Array<{ id: number; name: string }>;
  users: Array<{
    id: number;
    name: string;
    email: string;
    username: string | null;
    roles: string[];
    departments: string[];
    status: "ACTIVE" | "INACTIVE" | "LOCKED";
    createdAt: string;
  }>;
  page: number;
  size: number;
  totalPages: number;
  totalElements: number;
}

export interface UserManagementAiReport {
  summary: string;
  highlights: string[];
  recommendations: string[];
}

export const userManagementReportApi = {
  get: async (filters: UserManagementReportFilters): Promise<UserManagementReport> => {
    const response = await axiosInstance.get<UserManagementReport>("/user-management-report", { params: filters });
    return response.data;
  },

  exportCsv: async (filters: UserManagementReportFilters): Promise<Blob> => {
    const response = await axiosInstance.get<Blob>("/user-management-report/export", {
      params: filters,
      responseType: "blob",
    });
    return response.data;
  },

  analyze: async (filters: UserManagementReportFilters): Promise<UserManagementAiReport> => {
    const response = await axiosInstance.post<UserManagementAiReport>(
      "/user-management-report/ai-analysis",
      {},
      { params: filters, timeout: 90_000 },
    );
    return response.data;
  },
};
