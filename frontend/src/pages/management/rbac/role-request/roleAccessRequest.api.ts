import axiosInstance from "@/api/axios";
import type { PageResponse, Pagination } from "@/types";

export type RoleAccessRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "REVOKED";

export interface RoleAccessRequestDTO {
  id: number;
  requesterId: number;
  requesterName: string;
  requesterEmail: string;
  roleId: number | null;
  roleName: string;
  reason: string;
  status: RoleAccessRequestStatus;
  reviewerId: number | null;
  reviewerName: string | null;
  reviewerEmail: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  revokedById: number | null;
  revokedByName: string | null;
  revokedByEmail: string | null;
  revokedAt: string | null;
  revokeReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoleAccessOption {
  id: number;
  name: string;
  description: string | null;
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

interface RequestFilter {
  status?: RoleAccessRequestStatus;
  roleId?: string | number;
}

const path = "/role-requests";

export const roleAccessRequestApi = {
  getPage: async (
    pagination: Pagination,
    search?: string,
    filter?: RequestFilter,
  ): Promise<PageResponse<RoleAccessRequestDTO>> => {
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

    const { data } = await axiosInstance.get<SpringPage<RoleAccessRequestDTO>>(
      path,
      { params },
    );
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

  getById: async (id: number) =>
    (await axiosInstance.get<RoleAccessRequestDTO>(`${path}/${id}`)).data,

  getRoles: async () =>
    (await axiosInstance.get<RoleAccessOption[]>(`${path}/roles`)).data,

  getAvailableRoles: async () =>
    (await axiosInstance.get<RoleAccessOption[]>(`${path}/available-roles`)).data,

  create: async (roleId: number, reason: string) =>
    (
      await axiosInstance.post<RoleAccessRequestDTO>(path, { roleId, reason })
    ).data,

  approve: async (id: number, reviewNote: string) =>
    (
      await axiosInstance.patch<RoleAccessRequestDTO>(`${path}/${id}/approve`, {
        reviewNote: reviewNote || null,
      })
    ).data,

  reject: async (id: number, reviewNote: string) =>
    (
      await axiosInstance.patch<RoleAccessRequestDTO>(`${path}/${id}/reject`, {
        reviewNote,
      })
    ).data,

  revoke: async (id: number, revokeReason: string) =>
    (
      await axiosInstance.patch<RoleAccessRequestDTO>(`${path}/${id}/revoke`, {
        revokeReason: revokeReason || null,
      })
    ).data,

  cancel: async (id: number) =>
    (await axiosInstance.patch<RoleAccessRequestDTO>(`${path}/${id}/cancel`)).data,
};
