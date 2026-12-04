import axiosInstance from "@/api/axios";
import { createBaseApiService } from "@/api/base-service.api";
import type {
    DepartmentDTO,
    DepartmentFilter,
    DepartmentMember,
    DepartmentMemberPage,
    DepartmentStats,
    DepartmentTenantOption,
    DepartmentUserPage,
} from "@/types";
import type { LocationNode } from "@/types/features/rbac/location";

export interface BulkMembershipResult {
    succeeded: number[];
    failed: number[];
}

const BULK_BATCH_SIZE = 5;

async function runBulk(
    userIds: number[],
    request: (userId: number) => Promise<unknown>,
): Promise<BulkMembershipResult> {
    const result: BulkMembershipResult = { succeeded: [], failed: [] };
    for (let i = 0; i < userIds.length; i += BULK_BATCH_SIZE) {
        const batch = userIds.slice(i, i + BULK_BATCH_SIZE);
        const settled = await Promise.allSettled(batch.map(request));
        settled.forEach((outcome, index) => {
            (outcome.status === "fulfilled" ? result.succeeded : result.failed).push(batch[index]);
        });
    }
    return result;
}

const base = createBaseApiService<DepartmentDTO, DepartmentFilter>({
    path: "/departments",
});

export const departmentApi = Object.assign({}, base, {
    getStats: async (departmentId: number): Promise<DepartmentStats> => {
        const response = await axiosInstance.get<DepartmentStats>(
            `/departments/${departmentId}/stats`,
        );
        return response.data;
    },
    getLocationTree: async (): Promise<LocationNode[]> => {
        const response = await axiosInstance.get<LocationNode[]>("/departments/location-tree");
        return response.data;
    },
    getTenantOptions: async (): Promise<DepartmentTenantOption[]> => {
        const response = await axiosInstance.get<DepartmentTenantOption[]>("/departments/tenant-options");
        return response.data;
    },
    exportExcel: async (): Promise<Blob> => {
        const response = await axiosInstance.get<Blob>("/departments/export", {
            params: { format: "EXCEL" },
            responseType: "blob",
        });
        return response.data;
    },
    getUsers: async (
        departmentId: number,
        page: number,
        search: string,
        role?: string,
    ): Promise<DepartmentUserPage> => {
        const response = await axiosInstance.get<DepartmentUserPage>(
            `/departments/${departmentId}/users`,
            {
                params: {
                    page,
                    size: 10,
                    sort: "firstName,asc",
                    search: search || undefined,
                    role: role || undefined,
                },
            },
        );
        return response.data;
    },
    getUserRoles: async (departmentId: number): Promise<string[]> => {
        const response = await axiosInstance.get<string[]>(
            `/departments/${departmentId}/users/roles`,
        );
        return response.data;
    },
    getAvailableUsers: async (
        departmentId: number,
        page: number,
        search: string,
    ): Promise<DepartmentUserPage> => {
        const response = await axiosInstance.get<DepartmentUserPage>(
            `/departments/${departmentId}/available-users`,
            { params: { page, size: 10, sort: "firstName,asc", search: search || undefined } },
        );
        return response.data;
    },
    getAllUsers: async (
        departmentId: number,
        search: string,
        role?: string,
    ) => {
        const firstPage = await departmentApi.getUsers(departmentId, 0, search, role);
        const rest = await Promise.all(
            Array.from(
                { length: Math.max(0, firstPage.totalPages - 1) },
                (_, index) => departmentApi.getUsers(departmentId, index + 1, search, role),
            ),
        );
        return [firstPage, ...rest].flatMap((page) => page.content);
    },
    getMembers: async (
        departmentId: number,
        page: number,
        search: string,
    ): Promise<DepartmentMemberPage> => {
        const response = await axiosInstance.get<DepartmentMemberPage>(
            `/departments/${departmentId}/members`,
            { params: { page, size: 10, sort: "firstName,asc", search: search || undefined } },
        );
        return response.data;
    },
    /** Lấy toàn bộ thành viên (active students) của department, tự duyệt qua các trang. */
    getAllMembers: async (departmentId: number): Promise<DepartmentMember[]> => {
        const pageSize = 100;
        const fetchPage = async (page: number) =>
            (
                await axiosInstance.get<DepartmentMemberPage>(
                    `/departments/${departmentId}/members`,
                    { params: { page, size: pageSize, sort: "firstName,asc" } },
                )
            ).data;
        const first = await fetchPage(0);
        const rest = await Promise.all(
            Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, i) => fetchPage(i + 1)),
        );
        return [first, ...rest].flatMap((page) => page.content);
    },
    getAvailableStudents: async (
        departmentId: number,
        page: number,
        search: string,
    ): Promise<DepartmentMemberPage> => {
        const response = await axiosInstance.get<DepartmentMemberPage>(
            `/departments/${departmentId}/available-students`,
            { params: { page, size: 10, sort: "firstName,asc", search: search || undefined } },
        );
        return response.data;
    },
    assignStudent: async (departmentId: number, userId: number): Promise<void> => {
        await axiosInstance.put(`/departments/${departmentId}/members/${userId}`);
    },
    removeStudent: async (departmentId: number, userId: number): Promise<void> => {
        await axiosInstance.delete(`/departments/${departmentId}/members/${userId}`);
    },
    assignUser: async (departmentId: number, userId: number): Promise<void> => {
        await axiosInstance.put(`/departments/${departmentId}/members/${userId}`);
    },
    removeUser: async (departmentId: number, userId: number): Promise<void> => {
        await axiosInstance.delete(`/departments/${departmentId}/members/${userId}`);
    },
    /** Thêm nhiều sinh viên cùng lúc (gọi lần lượt từng lô nhỏ, không dừng khi có lỗi). */
    assignStudents: (departmentId: number, userIds: number[]): Promise<BulkMembershipResult> =>
        runBulk(userIds, (userId) =>
            axiosInstance.put(`/departments/${departmentId}/members/${userId}`),
        ),
    /** Xóa nhiều sinh viên khỏi department cùng lúc. */
    removeStudents: (departmentId: number, userIds: number[]): Promise<BulkMembershipResult> =>
        runBulk(userIds, (userId) =>
            axiosInstance.delete(`/departments/${departmentId}/members/${userId}`),
        ),
    assignUsers: (departmentId: number, userIds: number[]): Promise<BulkMembershipResult> =>
        runBulk(userIds, (userId) =>
            axiosInstance.put(`/departments/${departmentId}/members/${userId}`),
        ),
    removeUsers: (departmentId: number, userIds: number[]): Promise<BulkMembershipResult> =>
        runBulk(userIds, (userId) =>
            axiosInstance.delete(`/departments/${departmentId}/members/${userId}`),
        ),
});