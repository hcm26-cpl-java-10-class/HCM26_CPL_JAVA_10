import axiosInstance from "@/api/axios";
import type { PageResponse, Pagination } from "@/types";

export type RoleDelegationStatus =
  | "SCHEDULED"
  | "ACTIVE"
  | "EXPIRED"
  | "REVOKED";

export interface RoleDelegationDTO {
  id: number;
  delegatorId: number;
  delegatorName: string;
  delegatorEmail: string;
  delegateeId: number;
  delegateeName: string;
  delegateeEmail: string;
  roleId: number | null;
  roleName: string;
  startAt: string;
  endAt: string;
  reason: string;
  status: RoleDelegationStatus;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoleDelegationOption {
  id: number;
  name: string;
}

export interface RoleDelegationUserOption {
  id: number;
  name: string;
  email: string;
}

export interface RoleDelegationOptions {
  delegableRoles: RoleDelegationOption[];
  roleFilterOptions: RoleDelegationOption[];
  eligibleUsers: RoleDelegationUserOption[];
}

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T;
}

interface SpringPage<T> {
  content: T[];
  number?: number;
  page?: number;
  size?: number;
  totalPages: number;
  totalElements: number;
  first?: boolean;
  last?: boolean;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

interface DelegationFilter {
  status?: RoleDelegationStatus;
  roleId?: string | number;
}

interface CreateRoleDelegation {
  delegateeId: number;
  roleId: number;
  startAt: string;
  endAt: string;
  reason: string;
}

const path = "/role-delegations";

function unwrap<T>(response: ApiResponse<T>): T {
  if (!response?.success || response.data === undefined) {
    throw new Error(response?.message || "The server returned an invalid response.");
  }
  return response.data;
}

export const roleDelegationApi = {
  getPage: async (
    pagination: Pagination,
    search?: string,
    filter?: DelegationFilter,
  ): Promise<PageResponse<RoleDelegationDTO>> => {
    const params = new URLSearchParams();
    params.set("page", String(pagination.page ?? 0));
    params.set("size", String(pagination.size ?? 10));
    const sorts = pagination.sort
      ? Array.isArray(pagination.sort)
        ? pagination.sort
        : [pagination.sort]
      : [];
    sorts.forEach((sort) => params.append("sort", sort));
    if (search?.trim()) params.set("search", search.trim());
    if (filter?.status) params.set("status", filter.status);
    if (filter?.roleId) params.set("roleId", String(filter.roleId));

    const response = await axiosInstance.get<ApiResponse<SpringPage<RoleDelegationDTO>>>(
      path,
      { params },
    );
    const data = unwrap(response.data);
    const content = data.content ?? [];
    const page = data.number ?? data.page ?? pagination.page ?? 0;
    const size = data.size ?? pagination.size ?? 10;

    return {
      content,
      items: content,
      page,
      size,
      totalPages: data.totalPages,
      totalElements: data.totalElements,
      hasNext: data.hasNext ?? !data.last,
      hasPrevious: data.hasPrevious ?? !data.first,
    };
  },

  getById: async (id: number) => {
    const response = await axiosInstance.get<ApiResponse<RoleDelegationDTO>>(
      `${path}/${id}`,
    );
    return unwrap(response.data);
  },

  getOptions: async () => {
    const response = await axiosInstance.get<ApiResponse<RoleDelegationOptions>>(
      `${path}/options`,
    );
    return unwrap(response.data);
  },

  create: async (request: CreateRoleDelegation) => {
    const response = await axiosInstance.post<
      ApiResponse<RoleDelegationDTO>
    >(path, request);
    return unwrap(response.data);
  },

  revoke: async (id: number, revokeReason: string) => {
    const response = await axiosInstance.patch<ApiResponse<RoleDelegationDTO>>(
      `${path}/${id}/revoke`,
      { revokeReason: revokeReason || null },
    );
    return unwrap(response.data);
  },
};
