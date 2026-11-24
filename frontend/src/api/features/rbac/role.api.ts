import { createBaseApiService } from "@/api/base-service.api";
import type { RoleDTO, RoleFilter } from "@/types";

const path = "/roles";

const base = createBaseApiService<RoleDTO, RoleFilter>({
  path: path,
});

export const roleApi = Object.assign({}, base, {
  getPermissionIds: async (id: string) => {
    const role = await base.getById(id);
    return role.permissionIds ?? [];
  },
  updatePermissions: async (id: string, permissionIds: number[]) => {
    const role = await base.getById(id);
    return base.update(id, { ...role, permissionIds });
  },
});
