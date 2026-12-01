import type { UserDTO, UserGender } from "@/types";

export type UserFormValues = {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
  employeeCode: string;
  phone: string;
  dateOfBirth: string;
  gender: "" | UserGender;
  password: string;
  confirmPassword: string;
  description: string;
  status: NonNullable<UserDTO["status"]>;
  roleIds: Array<string | number>;
  departmentIds: Array<string | number>;
};

export type FieldErrors = Partial<Record<keyof UserFormValues, string[]>>;

/** roleId -> role name (e.g. "STUDENT", "TEACHER"), taken from the role list loaded for the form. */
export type RoleNameById = Record<string, string>;

export const STUDENT_ROLE = "STUDENT";

export function buildRoleNameById(roles: Array<{ id?: string | number; name?: string }>): RoleNameById {
  const map: RoleNameById = {};
  roles.forEach((r) => {
    if (r.id !== undefined && r.name) map[String(r.id)] = r.name;
  });
  return map;
}

/**
 * Employee code is required once any selected role is not STUDENT (ADMIN, TEACHER, PROGRAM_MANAGER,
 * MENTOR, CLASS_ADMIN...). A student-only account needs none: it gets a student code from the server.
 * Roles whose name is not known yet are ignored here; the server enforces the same rule.
 */
export function needsEmployeeCode(
  roleIds: Array<string | number>,
  roleNameById: RoleNameById,
): boolean {
  return roleIds.some((id) => {
    const name = roleNameById[String(id)];
    return !!name && name.toUpperCase() !== STUDENT_ROLE;
  });
}

export const emptyUserForm: UserFormValues = {
  firstName: "",
  lastName: "",
  username: "",
  email: "",
  employeeCode: "",
  phone: "",
  dateOfBirth: "",
  gender: "",
  password: "",
  confirmPassword: "",
  description: "",
  status: "ACTIVE",
  roleIds: [],
  departmentIds: [],
};

export function toFormValues(dto?: UserDTO): UserFormValues {
  if (!dto) return emptyUserForm;
  return {
    firstName: dto.firstName ?? "",
    lastName: dto.lastName ?? "",
    username: dto.username ?? "",
    email: dto.email ?? "",
    employeeCode: dto.employeeCode ?? "",
    phone: dto.phone ?? "",
    dateOfBirth: dto.dateOfBirth ?? "",
    gender: dto.gender ?? "",
    password: "",
    confirmPassword: "",
    description: dto.description ?? "",
    status: dto.status ?? (dto.isActive === false ? "INACTIVE" : "ACTIVE"),
    roleIds: dto.roleIds ?? [],
    departmentIds: dto.departmentIds ?? [],
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[A-Za-z0-9._-]{3,50}$/;
const PHONE_RE = /^(\+?\d{8,15})$/;

const BIRTH_DATE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

/** The date of birth is typed as yyyy-MM-dd; it must exist and must not be in the future. */
function validateBirthDate(
  text: string,
  required: boolean,
  add: (key: keyof UserFormValues, message: string) => void,
) {
  const value = text.trim();
  if (!value) {
    if (required) add("dateOfBirth", "Ngày sinh là bắt buộc");
    return;
  }
  const m = BIRTH_DATE_RE.exec(value);
  if (!m) {
    add("dateOfBirth", "Nhập ngày sinh theo dạng yyyy-MM-dd, ví dụ 2000-01-31");
    return;
  }
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    add("dateOfBirth", "Ngày này không tồn tại");
    return;
  }
  if (y < 1900) {
    add("dateOfBirth", "Ngày sinh không được trước năm 1900");
    return;
  }
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const normalized = `${y}-${pad(mo)}-${pad(d)}`;
  if (normalized > today) add("dateOfBirth", "Ngày sinh không được ở tương lai");
}

export function validateUserForm(
  v: UserFormValues,
  mode: "create" | "edit",
  roleNameById: RoleNameById = {},
): FieldErrors {
  const e: FieldErrors = {};
  const add = (k: keyof UserFormValues, msg: string) => (e[k] = [...(e[k] ?? []), msg]);

  if (!v.firstName.trim()) add("firstName", "Họ tên là bắt buộc");
  if (!v.username.trim()) add("username", "Username là bắt buộc");
  else if (!USERNAME_RE.test(v.username.trim()))
    add("username", "Username 3-50 ký tự, chỉ gồm chữ, số, . _ -");
  if (!v.email.trim()) add("email", "Email là bắt buộc");
  else if (!EMAIL_RE.test(v.email.trim())) add("email", "Email không hợp lệ");
  if (!v.employeeCode.trim() && needsEmployeeCode(v.roleIds, roleNameById))
    add("employeeCode", "Mã nhân viên là bắt buộc với role khác STUDENT");
  if (v.phone.trim() && !PHONE_RE.test(v.phone.replace(/[\s.-]/g, "")))
    add("phone", "Số điện thoại không hợp lệ");

  validateBirthDate(v.dateOfBirth, mode === "create", add);
  if (mode === "create" && !v.gender) add("gender", "Giới tính là bắt buộc");

  if (mode === "create" && !v.password) add("password", "Mật khẩu là bắt buộc");
  if (v.password && v.password.length < 8) add("password", "Mật khẩu tối thiểu 8 ký tự");
  if (v.password && v.password.length > 64) add("password", "Mật khẩu tối đa 64 ký tự");
  if (v.password && /\s/.test(v.password)) add("password", "Mật khẩu không được chứa khoảng trắng");
  if (v.password && !(/\p{L}/u.test(v.password) && /\d/.test(v.password)))
    add("password", "Mật khẩu phải có ít nhất một chữ cái và một chữ số");
  if (v.password && v.password !== v.confirmPassword)
    add("confirmPassword", "Mật khẩu xác nhận không khớp");

  if (v.roleIds.length === 0) add("roleIds", "Chọn ít nhất 1 role");
  return e;
}

/** 2000-1-5 becomes 2000-01-05, the format the server reads. */
function normalizeBirthDate(text: string): string {
  const m = BIRTH_DATE_RE.exec(text);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : text;
}

export function toPayload(v: UserFormValues, mode: "create" | "edit"): UserDTO {
  const payload: UserDTO = {
    firstName: v.firstName.trim(),
    lastName: v.lastName.trim(),
    username: v.username.trim(),
    email: v.email.trim(),
    employeeCode: v.employeeCode.trim(),
    phone: v.phone.trim(),
    description: v.description.trim(),
    dateOfBirth: v.dateOfBirth.trim() ? normalizeBirthDate(v.dateOfBirth.trim()) : undefined,
    gender: v.gender || undefined,
    status: v.status,
    isActive: v.status === "ACTIVE",
    roleIds: v.roleIds,
    departmentIds: v.departmentIds,
  };
  if (v.password || mode === "create") payload.password = v.password;
  return payload;
}

export function extractServerErrors(error: any): { fieldErrors: FieldErrors; message: string } {
  const data = error?.response?.data;
  return {
    fieldErrors: (data?.errors ?? {}) as FieldErrors,
    message: data?.message || "Đã có lỗi xảy ra, vui lòng thử lại.",
  };
}
