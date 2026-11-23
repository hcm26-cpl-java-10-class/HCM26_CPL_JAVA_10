import type { BaseDTO, BaseFilter } from "@/types/common/base";

export interface RoleDTO extends BaseDTO {
  name?: string;
  description?: string;
  isSystem?: boolean;
  userCount?: number;
  permissionIds?: number[];
}

export interface RoleFilter extends BaseFilter {
  permissionIds?: number[];
}

export interface RolePermissionMatrixItem {
  id: number;
  name: string;
  description?: string;
  resource: string;
  action: string;
}
