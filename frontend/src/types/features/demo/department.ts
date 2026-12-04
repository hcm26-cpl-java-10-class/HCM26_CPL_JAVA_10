import type { BaseDTO, BaseFilter } from "@/types/common/base";

export interface DepartmentDTO extends BaseDTO {
  name?: string;
  code?: string;
  description?: string;
  locationId?: number | null;
  locationName?: string | null;
  locationPath?: string | null;
  tenantId?: number | null;
  tenantName?: string | null;
  parentDepartmentId?: string | number | null;
  status?: string;
  version?: number;
  clearLocation?: boolean;
}

export interface DepartmentFilter extends BaseFilter {
  name?: string;
  code?: string;
  locationId?: number;
  unassignedLocation?: boolean;
  nameInitial?: string;
  parentDepartmentId?: string | number;
}

export interface DepartmentStats {
  members: number;
  enrolledCourses: number;
  totalUsers: number;
}

export interface DepartmentTenantOption {
  id: number;
  code: string;
  name: string;
}

export interface DepartmentUser {
  id: number;
  fullName: string;
  email: string;
  roles: string[];
  status: string;
  studentCode?: string | null;
}

export interface DepartmentUserPage {
  content: DepartmentUser[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface DepartmentMember {
  id: number;
  email: string;
  firstName: string;
  lastName?: string | null;
  departmentId?: number | null;
  departmentName?: string | null;
}

export interface DepartmentMemberPage {
  content: DepartmentMember[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
