import type { StudentSummaryDTO, UserDTO, UserFilter } from "@/types";
import { createBaseApiService } from "../../base-service.api";
import axiosInstance from "../../axios";

const path = "/users";

const base = createBaseApiService<UserDTO, UserFilter>({ path: path });

export const userApi = Object.assign({}, base, {

    getAll: async (): Promise<UserDTO[]> => {
        const firstPage = await base.getPage({ page: 0, size: 500 });
        const remainingPages = await Promise.all(
            Array.from({ length: Math.max(0, firstPage.totalPages - 1) }, (_, index) =>
                base.getPage({ page: index + 1, size: 500 }),
            ),
        );
        return [...firstPage.content, ...remainingPages.flatMap((page) => page.content)];
    },

    getStudents: async (): Promise<StudentSummaryDTO[]> => {
        const response = await axiosInstance.get<StudentSummaryDTO[]>(`${path}/students`);
        return response.data;
    },

    resetPassword: async (id: string | number): Promise<void> => {
        await axiosInstance.post(`${path}/${encodeURIComponent(String(id))}/reset-password`);
    },

    lockUser: async (id: string | number): Promise<void> => {
        await axiosInstance.patch(`${path}/${encodeURIComponent(String(id))}/lock`);
    },

    unlockUser: async (id: string | number): Promise<void> => {
        await axiosInstance.patch(`${path}/${encodeURIComponent(String(id))}/unlock`);
    },
});
