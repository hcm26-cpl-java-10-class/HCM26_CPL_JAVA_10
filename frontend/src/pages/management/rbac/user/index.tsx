import { userApi } from "@/api";
import { departmentApi } from "@/api/features/rbac/department.api";
import { roleApi } from "@/api/features/rbac/role.api";
import { PermissionGate } from "@/components/PermissionGate";
import { Button } from "@/components/ui/button";
import { KeyRound } from "lucide-react";
import { UserDetailPage } from "./pages/UserDetailPage";
import { UserEditPage } from "./pages/UserEditPage";
import {
  auditableFieldsSchema,
  USER_GENDER_OPTIONS,
  type EntityConfig,
  type EntitySchema,
  type FieldSchema,
} from "@/types";
import { extractServerErrors } from "./user-form.utils";

const USERNAME_RE = /^[A-Za-z0-9._-]{3,50}$/;
const PHONE_RE = /^\+?\d{8,15}$/;
const BIRTH_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Ngày sinh (yyyy-MM-dd từ ô chọn ngày): phải tồn tại, không ở tương lai, không trước 1900. */
function validateBirthDate(value: unknown): string | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return null;
  const m = BIRTH_DATE_RE.exec(text);
  if (!m) return "Invalid date of birth";
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    return "This date does not exist";
  }
  if (y < 1900) return "Date of birth cannot be before 1900";
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  if (text > today) return "Date of birth cannot be in the future";
  return null;
}

/** Cùng luật với PasswordPolicy ở backend: 8-64 ký tự, có chữ + số, không khoảng trắng. */
function validatePassword(value: unknown): string | null {
  const text = typeof value === "string" ? value : "";
  if (!text) return null;
  if (text.length < 8 || text.length > 64) return "Password must be 8-64 characters";
  if (/\s/.test(text)) return "Password must not contain spaces";
  if (!(/\p{L}/u.test(text) && /\d/.test(text))) {
    return "Password must contain at least one letter and one number";
  }
  return null;
}

/**
 * roleId -> role name, filled when the form shows the Role list (see `filterItems` below).
 * It lets the form know whether a selected role is STUDENT or not.
 */
const roleNameById: Record<string, string> = {};

async function resetUserPassword(userId: string | number, email: string) {
  const confirmed = window.confirm(
    `Đặt lại mật khẩu cho ${email} về mật khẩu ban đầu dựa trên email và ngày sinh? Người dùng sẽ phải đổi mật khẩu khi đăng nhập tiếp theo. Các phiên đăng nhập hiện tại sẽ bị thu hồi.`,
  );
  if (!confirmed) return;

  try {
    await userApi.resetPassword(userId);
    window.alert("Đã đặt lại mật khẩu. Người dùng cần đổi mật khẩu ở lần đăng nhập tiếp theo.");
  } catch (error) {
    window.alert(extractServerErrors(error).message);
  }
}

const userSchema: EntitySchema = {
  entityName: "user",
  idField: "id",
  fields: [
    {
      name: "username",
      label: "Tên đăng nhập",
      type: "text",
      sortable: true,
      counterOnly: true,
      validation: {
        required: true,
        maxLength: 50,
        pattern: {
          regex: USERNAME_RE,
          message: "Username must be 3-50 characters: letters, digits, '.', '_' or '-'",
        },
      },
    },
    {
      name: "employeeCode",
      label: "Mã nhân viên",
      type: "text",
      sortable: true,
      counterOnly: true,
      validation: { maxLength: 50 },
    },
    {
      // Mã sinh viên do hệ thống tự sinh (SE + 6 số) khi user có role STUDENT, nên không nhập trong form.
      name: "userCode",
      label: "Mã sinh viên",
      type: "text",
      sortable: true,
      editable: false,
    },
    {
      name: "email",
      label: "Email",
      type: "text",
      sortable: true,
      bold: true,
      counterOnly: true,
      validation: { required: true, maxLength: 100 },
    },
    {
      name: "firstName",
      label: "Tên",
      type: "text",
      sortable: true,
      counterOnly: true,
      validation: { required: true, maxLength: 100 },
    },
    {
      name: "lastName",
      label: "Họ",
      type: "text",
      sortable: true,
      counterOnly: true,
      validation: { maxLength: 100 },
    },
    {
      name: "phone",
      label: "Số điện thoại",
      type: "text",
      visible: false,
      counterOnly: true,
      validation: {
        maxLength: 30,
        custom: (value) => {
          const text = typeof value === "string" ? value.trim() : "";
          if (!text) return null;
          return PHONE_RE.test(text.replace(/[\s.-]/g, "")) ? null : "Phone number is invalid";
        },
      },
    },
    {
      name: "dateOfBirth",
      label: "Ngày sinh",
      type: "date",
      visible: false,
      counterOnly: true,
      validation: { required: true, custom: (value) => validateBirthDate(value) },
    },
    {
      name: "gender",
      label: "Giới tính",
      type: "select",
      visible: false,
      options: USER_GENDER_OPTIONS,
      counterOnly: true,
      validation: { required: true },
    },
    {
      name: "temporaryLockedUntil",
      label: "Khóa tạm đến",
      type: "datetime",
      sortable: true,
      editable: false,
      counterOnly: true,
    },
    {
      name: "password",
      label: "Mật khẩu",
      type: "password",
      visible: false,
      hideable: false,
      counterOnly: true,
      validation: { required: true, maxLength: 64, custom: (value) => validatePassword(value) },
    },
    {
      name: "description",
      label: "Mô tả",
      type: "textarea",
      visible: false,
      counterOnly: true,
      validation: { maxLength: 500 },
    },
    {
      name: "roleIds",
      label: "Vai trò",
      type: "relation",
      relation: {
        api: roleApi,
        valueField: "id",
        labelField: "name",
        multiple: true,
        // Ghi nhớ tên role để biết role nào là STUDENT (không đổi danh sách hiển thị).
        filterItems: (items) => {
          items.forEach((r: { id?: string | number; name?: string }) => {
            if (r?.id !== undefined && r?.name) roleNameById[String(r.id)] = r.name;
          });
          return items;
        },
      },
      filterable: true,
      filterType: "select",
      counterOnly: true,
      validation: { required: true },
    },
    {
      name: "departmentIds",
      label: "Phòng ban",
      type: "relation",
      relation: {
        api: departmentApi,
        valueField: "id",
        labelField: "name",
        multiple: true,
      },
      filterable: true,
      filterType: "select",
      counterOnly: true,
    },
    ...(auditableFieldsSchema as FieldSchema[]),
  ],
  /** Mã nhân viên bắt buộc khi có ít nhất một role khác STUDENT; user chỉ có STUDENT thì không cần. */
  validate: (values) => {
    const roleIds: Array<string | number> = Array.isArray(values.roleIds) ? values.roleIds : [];
    const needsCode = roleIds.some((id) => {
      const name = roleNameById[String(id)];
      return !!name && name.toUpperCase() !== "STUDENT";
    });
    const code = typeof values.employeeCode === "string" ? values.employeeCode.trim() : "";
    const errors: Record<string, string[]> = {};
    if (needsCode && !code) {
      errors.employeeCode = ["Employee code is required for roles other than STUDENT"];
    }
    return errors;
  },
};

/**
 * Tạo mới dùng form modal chung (FormModal + validateForm) như trước đây,
 * nên không khai báo `actionPages.create`. Sửa / xem chi tiết vẫn dùng trang riêng.
 */
export const entityConfig: EntityConfig = {
  name: "Người dùng",
  path: "/users",
  api: userApi,
  schema: userSchema,
  extraRowActions: (row) => row?.id && row?.email ? (
    <PermissionGate permission="USER_UPDATE">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-8"
        title={row.dateOfBirth ? "Đặt lại mật khẩu" : "Không thể đặt lại vì tài khoản chưa có ngày sinh"}
        aria-label="Đặt lại mật khẩu"
        disabled={!row.dateOfBirth}
        onClick={(event) => {
          event.stopPropagation();
          void resetUserPassword(row.id, row.email);
        }}
      >
        <KeyRound className="size-4" />
      </Button>
    </PermissionGate>
  ) : null,
  actionPages: {
    edit: { path: "/users/:id/edit", component: UserEditPage },
    detail: { path: "/users/:id/detail", component: UserDetailPage },
  },
};
