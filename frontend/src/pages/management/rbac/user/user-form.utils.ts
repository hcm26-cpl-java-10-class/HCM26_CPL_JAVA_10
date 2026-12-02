import type { UserDTO } from "@/types";

export type UserFormValues = {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  username: string;
  email: string;
  employeeCode: string;
  phone: string;
  password: string;
  confirmPassword: string;
  description: string;
  status: NonNullable<UserDTO["status"]>;
  roleIds: Array<string | number>;
  departmentIds: Array<string | number>;
};

export type FieldErrors = Partial<Record<keyof UserFormValues, string[]>>;

export const emptyUserForm: UserFormValues = {
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  gender: "",
  username: "",
  email: "",
  employeeCode: "",
  phone: "",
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
    dateOfBirth: dto.dateOfBirth ?? "",
    gender: dto.gender ?? "",
    username: dto.username ?? "",
    email: dto.email ?? "",
    employeeCode: dto.employeeCode ?? "",
    phone: dto.phone ?? "",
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

export function validateUserForm(v: UserFormValues, mode: "create" | "edit"): FieldErrors {
  const e: FieldErrors = {};
  const add = (k: keyof UserFormValues, msg: string) => (e[k] = [...(e[k] ?? []), msg]);

  if (!v.firstName.trim()) add("firstName", "Họ tên là bắt buộc");
  if (mode === "create" && !v.dateOfBirth) add("dateOfBirth", "Ngày sinh là bắt buộc");
  if (mode === "create" && !v.gender) add("gender", "Giới tính là bắt buộc");
  const today = new Date();
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  const todayIso = today.toISOString().slice(0, 10);
  if (v.dateOfBirth && (v.dateOfBirth < "1900-01-01" || v.dateOfBirth > todayIso)) {
    add("dateOfBirth", "Ngày sinh phải từ 01/01/1900 đến hôm nay");
  }
  if (!v.username.trim()) add("username", "Username là bắt buộc");
  else if (!USERNAME_RE.test(v.username.trim()))
    add("username", "Username 3-50 ký tự, chỉ gồm chữ, số, . _ -");
  if (!v.email.trim()) add("email", "Email là bắt buộc");
  else if (!EMAIL_RE.test(v.email.trim())) add("email", "Email không hợp lệ");
  if (!v.employeeCode.trim()) add("employeeCode", "Mã nhân viên là bắt buộc");
  else if (v.employeeCode.length > 50) add("employeeCode", "Mã nhân viên tối đa 50 ký tự");
  if (v.phone.trim() && !PHONE_RE.test(v.phone.replace(/[\s.-]/g, "")))
    add("phone", "Số điện thoại không hợp lệ");
  if (v.phone.length > 30) add("phone", "Số điện thoại tối đa 30 ký tự");
  if (v.description.length > 500) add("description", "Mô tả tối đa 500 ký tự");

  if (v.password && v.password.length < 8) add("password", "Mật khẩu tối thiểu 8 ký tự");
  if (v.password && v.password !== v.confirmPassword)
    add("confirmPassword", "Mật khẩu xác nhận không khớp");

  if (v.roleIds.length === 0) add("roleIds", "Chọn ít nhất 1 role");
  return e;
}

export function toPayload(v: UserFormValues): UserDTO {
  const payload: UserDTO = {
    firstName: v.firstName.trim(),
    lastName: v.lastName.trim(),
    username: v.username.trim(),
    email: v.email.trim(),
    employeeCode: v.employeeCode.trim(),
    phone: v.phone.trim(),
    description: v.description.trim(),
    status: v.status,
    isActive: v.status === "ACTIVE",
    roleIds: v.roleIds,
    departmentIds: v.departmentIds,
  };
  if (v.dateOfBirth) payload.dateOfBirth = v.dateOfBirth;
  if (v.gender) payload.gender = v.gender;
  if (v.password) payload.password = v.password;
  return payload;
}

export function extractServerErrors(error: any): { fieldErrors: FieldErrors; message: string } {
  const data = error?.response?.data;
  const supportedFields = new Set<keyof UserFormValues>([
    "firstName", "lastName", "dateOfBirth", "gender", "username", "email",
    "employeeCode", "phone", "password", "confirmPassword", "description",
    "roleIds", "departmentIds", "status",
  ]);
  const rawErrors = data?.errors ?? {};
  const fieldErrors: FieldErrors = {};
  for (const [key, value] of Object.entries(rawErrors)) {
    if (!supportedFields.has(key as keyof UserFormValues)) continue;
    const messages = Array.isArray(value) ? value : [String(value)];
    fieldErrors[key as keyof UserFormValues] = messages.map((message) => {
      const text = String(message);
      if (text === "Gender is required") return "Giới tính là bắt buộc";
      if (text === "Date of birth is required") return "Ngày sinh là bắt buộc";
      if (text === "At least one role is required") return "Vui lòng chọn ít nhất một vai trò";
      if (text === "Email is required") return "Email là bắt buộc";
      if (text === "Email should be valid") return "Email không đúng định dạng";
      if (text === "Username is required") return "Username là bắt buộc";
      if (text.startsWith("Username must be")) return "Username phải từ 3 đến 50 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới hoặc gạch ngang";
      if (text === "Employee code must not exceed 50 characters") return "Mã nhân viên tối đa 50 ký tự";
      if (text === "Phone must not exceed 30 characters") return "Số điện thoại tối đa 30 ký tự";
      if (text === "Description must not exceed 500 characters") return "Mô tả tối đa 500 ký tự";
      return text;
    });
  }
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  return {
    fieldErrors,
    message: hasFieldErrors
      ? "Vui lòng kiểm tra các trường được đánh dấu."
      : data?.message === "Validation failed"
        ? "Thông tin chưa hợp lệ. Kiểm tra các trường bắt buộc và giới hạn ký tự."
        : data?.message || "Đã có lỗi xảy ra, vui lòng thử lại.",
  };
}
