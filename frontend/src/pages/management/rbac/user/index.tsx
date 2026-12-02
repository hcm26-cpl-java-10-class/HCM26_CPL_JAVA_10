import { userApi } from "@/api";
import { departmentApi } from "@/api/features/rbac/department.api";
import { roleApi } from "@/api/features/rbac/role.api";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";
import { normalizeRole } from "@/utils/rbac.utils";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UnlockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { UserCreatePage } from "./pages/UserCreatePage";
import { UserDetailPage } from "./pages/UserDetailPage";
import { UserEditPage } from "./pages/UserEditPage";
import {
  auditableFieldsSchema,
  type EntityConfig,
  type EntitySchema,
  type FieldSchema,
} from "@/types";

const userSchema: EntitySchema = {
  entityName: "user",
  idField: "id",
  fields: [
    {
      name: "username",
      label: "Username",
      type: "text",
      sortable: true,
    },
    {
      name: "employeeCode",
      label: "Mã nhân viên",
      type: "text",
      sortable: true,
    },
    {
      name: "userCode",
      label: "Mã sinh viên",
      type: "text",
      sortable: true,
    },
    {
      name: "email",
      label: "Email",
      type: "text",
      sortable: true,
      bold: true,
    },
    {
      name: "firstName",
      label: "First Name",
      type: "text",
      sortable: true,
    },
    {
      name: "lastName",
      label: "Last Name",
      type: "text",
      sortable: true,
    },
    {
      name: "dateOfBirth",
      label: "Ngày sinh",
      type: "date",
      sortable: true,
    },
    {
      name: "password",
      label: "Password",
      type: "password",
      visible: false,
      hideable: false,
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
    },
    ...(auditableFieldsSchema as FieldSchema[]),
  ],
};

function UserRowUnlockAction({ row }: { row: any }) {
  const queryClient = useQueryClient();
  const { activeRole, isPreviewMode } = usePermissions();
  const isAdmin = normalizeRole(activeRole) === "ADMIN" && !isPreviewMode;

  const unlockMutation = useMutation({
    mutationFn: () => userApi.unlockUser(row.id),
    onSuccess: async () => {
      toast.success(`Đã mở khóa tài khoản ${row.email ?? ""}`.trim());
      await queryClient.invalidateQueries({ queryKey: ["user"] });
    },
    onError: () => {
      toast.error("Không thể mở khóa tài khoản.");
    },
  });

  if (!isAdmin || row?.status !== "LOCKED" || !row?.id) {
    return null;
  }

  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      className="h-7 w-7"
      title="Mở khóa tài khoản"
      aria-label={`Mở khóa tài khoản ${row.email ?? row.id}`}
      disabled={unlockMutation.isPending}
      onClick={() => unlockMutation.mutate()}
    >
      <UnlockKeyhole className="h-4 w-4" />
    </Button>
  );
}

export const entityConfig: EntityConfig = {
  name: "User",
  path: "/users",
  api: userApi,
  schema: userSchema,
  extraRowActions: (row) => <UserRowUnlockAction row={row} />,
  actionPages: {
    create: { path: "/users/create", component: UserCreatePage },
    edit: { path: "/users/:id/edit", component: UserEditPage },
    detail: { path: "/users/:id/detail", component: UserDetailPage },
  },
};
