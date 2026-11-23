import { createBaseApiService } from "@/api/base-service.api";
import axiosInstance from "@/api/axios";
import type { RoleDTO, RoleFilter } from "@/types";

const path = "/roles";

const base = createBaseApiService<RoleDTO, RoleFilter>({
  path: path,
});

export const roleApi = Object.assign({}, base, {
  getPermissionIds: async (id: string | number): Promise<number[]> => {
    const response = await axiosInstance.get<number[]>(`${path}/${id}/permissions`);
    return response.data;
  },
  updatePermissions: async (
    id: string | number,
    permissionIds: number[],
  ): Promise<RoleDTO> => {
    const response = await axiosInstance.put<RoleDTO>(
      `${path}/${id}/permissions`,
      permissionIds,
    );
    return response.data;
  },
});
