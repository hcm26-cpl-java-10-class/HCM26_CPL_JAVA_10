import { userApi } from "@/api";
import { departmentApi } from "@/api/features/rbac/department.api";
import { roleApi } from "@/api/features/rbac/role.api";
import {
  auditableFieldsSchema,
  GENDER_OPTIONS,
  type EntityConfig,
  type EntitySchema,
  type FieldSchema,
} from "@/types";
import { validatePasswordStrength } from "@/utils/password.utils";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NAME_PATTERN = /^[\p{L}][\p{L}\s.'-]*$/u;
const PHONE_PATTERN = /^\+?\d{8,15}$/;

const userSchema: EntitySchema = {
  entityName: "user",
  idField: "id",
  fields: [
    {
      name: "email",
      label: "Email",
      type: "text",
      placeholder: "name@company.com",
      sortable: true,
      bold: true,
      validation: {
        required: true,
        maxLength: 100,
        pattern: {
          regex: EMAIL_PATTERN,
          message: "Enter a valid email address, e.g. name@company.com.",
        },
      },
    },
    {
      name: "fullName",
      label: "Full Name",
      type: "text",
      sortable: true,
      editable: false,
    },
    {
      name: "firstName",
      label: "First Name",
      type: "text",
      visible: false,
      hideable: false,
      sortable: true,
      validation: {
        required: true,
        maxLength: 100,
        pattern: {
          regex: NAME_PATTERN,
          message: "Use letters, spaces, dots, apostrophes or hyphens only.",
        },
      },
    },
    {
      name: "lastName",
      label: "Last Name",
      type: "text",
      visible: false,
      hideable: false,
      sortable: true,
      validation: {
        maxLength: 100,
        pattern: {
          regex: NAME_PATTERN,
          message: "Use letters, spaces, dots, apostrophes or hyphens only.",
        },
      },
    },
    {
      name: "phone",
      label: "Phone",
      type: "text",
      placeholder: "0901234567",
      visible: false,
      validation: {
        maxLength: 16,
        pattern: {
          regex: PHONE_PATTERN,
          message: "Enter 8-15 digits, optionally starting with +.",
        },
      },
    },
    {
      name: "password",
      label: "Password",
      type: "password",
      visible: false,
      hideable: false,
      validation: {
        maxLength: 64,
        custom: (value, _form, { isEdit }) => {
          const password = String(value ?? "");
          if (!password) return isEdit ? undefined : "Password is required.";
          return validatePasswordStrength(password);
        },
      },
      hint: "No email is sent: give this initial password to the user. When editing, leave blank to keep the current password.",
    },
    {
      name: "confirmPassword",
      label: "Confirm Password",
      type: "password",
      placeholder: "Re-enter the password",
      visible: false,
      hideable: false,
      transient: true,
      validation: {
        maxLength: 64,
        custom: (value, form, { isEdit }) => {
          const password = String(form.password ?? "");
          const confirm = String(value ?? "");
          if (!isEdit && !confirm) return "Please re-enter the password to confirm it.";
          if (password && !confirm) return "Please re-enter the password to confirm it.";
          if (confirm && confirm !== password) return "Passwords do not match.";
          return undefined;
        },
      },
    },
    {
      name: "roleIds",
      label: "Role",
      type: "relation",
      relation: {
        api: roleApi,
        valueField: "id",
        labelField: "name",
        multiple: true,
      },
      filterable: true,
      filterType: "select",
      validation: { required: true },
    },
    {
      name: "departmentIds",
      label: "Department",
      type: "relation",
      relation: {
        api: departmentApi,
        valueField: "id",
        labelField: "name",
        multiple: true,
      },
      filterable: true,
      filterType: "select",
    },
    {
      name: "dateOfBirth",
      label: "Date of Birth",
      type: "text",
      placeholder: "2000-01-31",
      visible: false,
      validation: {
        pattern: {
          regex: /^\d{4}-\d{1,2}-\d{1,2}$/,
          message: "Use the format yyyy-MM-dd, for example 2000-01-31.",
        },
        custom: (value, _form, { isEdit }) => {
          if (!String(value ?? "").trim()) {
            return isEdit ? undefined : "Date of Birth is required.";
          }
          const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(value ?? "").trim());
          if (!m) return undefined;
          const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
          const date = new Date(Date.UTC(y, mo - 1, d));
          if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d)
            return "This date does not exist.";
          const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
          if (iso > new Date().toISOString().slice(0, 10)) return "Date of birth cannot be in the future.";
          return undefined;
        },
      },
    },
    {
      name: "gender",
      label: "Gender",
      type: "select",
      options: GENDER_OPTIONS,
      visible: false,
      validation: {
        custom: (value, _form, { isEdit }) =>
          !isEdit && !value ? "Gender is required." : undefined,
      },
    },
    {
      name: "description",
      label: "Description",
      type: "textarea",
      visible: false,
      validation: { maxLength: 500 },
    },
    ...(auditableFieldsSchema as FieldSchema[]),
  ],
};

export const entityConfig: EntityConfig = {
  name: "User",
  path: "/users",
  api: userApi,
  schema: userSchema,
};
