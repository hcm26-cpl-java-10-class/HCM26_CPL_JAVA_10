import type { BaseDTO, BaseFilter } from "@/types/common/base";

export type UserStatus = "ACTIVE" | "LOCKED" | "INACTIVE";

export const USER_STATUS_OPTIONS: { value: UserStatus; label: string }[] = [
  { value: "ACTIVE", label: "Hoạt động" },
  { value: "LOCKED", label: "Bị khóa" },
  { value: "INACTIVE", label: "Ngưng hoạt động" },
];

export type UserGender = "MALE" | "FEMALE" | "OTHER";

export const USER_GENDER_OPTIONS: { label: string; value: UserGender }[] = [
  { label: "Nam", value: "MALE" },
  { label: "Nữ", value: "FEMALE" },
  { label: "Khác", value: "OTHER" },
];

export interface UserDTO extends BaseDTO {
  username?: string;
  email?: string;
  userCode?: string | null;
  password?: string;
  firstName?: string;
  lastName?: string;
  employeeCode?: string;
  phone?: string;
  /** yyyy-MM-dd */
  dateOfBirth?: string | null;
  gender?: UserGender | null;
  description?: string;
  status?: UserStatus;
  temporaryLockedUntil?: string | null;

  roleIds?: Array<string | number>;

  departmentIds?: Array<string | number>;
  lastLoginAt?: string;
  departmentId?: number | null;
  departmentName?: string | null;
  departmentNames?: string[];
  clearDepartment?: boolean;
}

export interface UserFilter extends BaseFilter {
  departmentId?: number;
  roleIds?: Array<string | number>;
  departmentIds?: Array<string | number>;
  status?: UserStatus;
}

export interface StudentSummaryDTO {
  id: number;
  email: string;
  fullName: string;
}
