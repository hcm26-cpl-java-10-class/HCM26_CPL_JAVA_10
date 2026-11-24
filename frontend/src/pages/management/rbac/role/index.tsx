import { permissionApi, roleApi } from "@/api";
import { ProTable } from "@/components/datatable/ProTable";
import { MainLayout } from "@/components/layout/MainLayout";
import { CardItem } from "@/components/datatable/table/card/CardItem";
import { TooltipWrapper } from "@/components/datatable/common/TooltipWrapper";
import ActionButton from "@/components/datatable/common/ActionButton";
import { ConfirmDeleteModal } from "@/components/datatable/modal/ConfirmDeleteModal";
import { PermissionGate } from "@/components/PermissionGate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useProTable } from "@/components/datatable/hook/useProTable";
import { usePermissions } from "@/hooks/usePermissions";
import type { EntityConfig, EntitySchema, Pagination } from "@/types";
import type { PageResponse } from "@/types/common/pageable";
import type { PermissionDTO } from "@/types/features/rbac/permission";
import type { RoleDTO, RoleFilter } from "@/types/features/rbac/role";
import { normalizeRole, STUDENT_ROLE } from "@/utils/rbac.utils";
import { Copy, Eye, Pen, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

// Role page fields are intentionally limited to the columns shown in the UI:
// Name, Description, Permissions, Users, Status, and Created At.
const roleSchema: EntitySchema = {
  entityName: "role",
  idField: "id",
  fields: [
    {
      name: "name",
      label: "Name",
      type: "text",
      sortable: true,
      filterable: true,
      filterType: "text",
      bold: true,
      width: 260,
      minWidth: 230,
      renderCell: (value, row) => (
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-semibold">{String(value ?? "—")}</span>
          <Badge
            variant={row?.isSystem === true ? "default" : "secondary"}
            className="shrink-0"
          >
            {row?.isSystem === true ? "System" : "Custom"}
          </Badge>
        </div>
      ),
    },
    {
      name: "description",
      label: "Description",
      type: "textarea",
      sortable: true,
      filterable: true,
      filterType: "text",
      width: 180,
      minWidth: 150,
    },
    {
      name: "permissionIds",
      label: "Permissions",
      type: "relation",
      editable: true,
      width: 190,
      minWidth: 150,
      relation: {
        api: permissionApi,
        valueField: "id",
        labelField: "name",
        multiple: true,
      },
      filterable: true,
      filterType: "select",
    },
    {
      name: "userCount",
      label: "Users",
      type: "number",
      width: 70,
      minWidth: 60,
      editable: false,
      renderCell: (value) => (
        <span className="tabular-nums">{Number(value ?? 0)}</span>
      ),
    },
    {
      name: "isActive",
      label: "Status",
      type: "boolean",
      width: 90,
      booleanLabels: {
        true: "Active",
        false: "Inactive",
        trueColor: "bg-blue-500 text-white",
        falseColor: "bg-red-500 text-white",
      },
      filterable: true,
      filterType: "boolean",
    },
    {
      name: "createdAt",
      label: "Created At",
      type: "date",
      sortable: true,
      editable: false,
      width: 210,
      minWidth: 200,
      renderCell: (value) => {
        if (!value) return <span className="text-muted-foreground">—</span>;
        const date = new Date(String(value));
        if (Number.isNaN(date.getTime())) {
          return <span className="text-muted-foreground">—</span>;
        }
        const time = date.toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        });
        const day = date.toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        });
        return <span className="whitespace-nowrap">{time} {day}</span>;
      },
    },
  ],
};

export const entityConfig: EntityConfig = {
  name: "Role",
  path: "/roles",
  api: roleApi,
  schema: roleSchema,
};

type RoleListFilter = RoleFilter & {
  name?: string;
  description?: string;
};

const roleTableApi = Object.assign({}, roleApi, {
  getPage: async (
    pagination: Pagination,
    search?: string,
    filter?: RoleListFilter,
  ): Promise<PageResponse<RoleDTO>> => {
    const { name, description, ...serverFilters } = filter ?? { ids: [] };
    const nameQuery = name?.trim().toLowerCase();
    const descriptionQuery = description?.trim().toLowerCase();

    if (!nameQuery && !descriptionQuery) {
      return roleApi.getPage(pagination, search, serverFilters);
    }

    const response = await roleApi.getPage(
      { ...pagination, page: 0, size: 9999 },
      search,
      serverFilters,
    );
    const matchingRoles = response.content.filter((role) => {
      const matchesName =
        !nameQuery || role.name?.toLowerCase().includes(nameQuery);
      const matchesDescription =
        !descriptionQuery ||
        role.description?.toLowerCase().includes(descriptionQuery);
      return matchesName && matchesDescription;
    });
    const page = Math.max(0, pagination.page ?? 0);
    const size = Math.max(1, pagination.size ?? 10);
    const content = matchingRoles.slice(page * size, (page + 1) * size);
    const totalPages = Math.ceil(matchingRoles.length / size);

    return {
      ...response,
      content,
      items: content,
      page,
      size,
      totalElements: matchingRoles.length,
      totalPages,
      hasNext: page + 1 < totalPages,
      hasPrevious: page > 0,
    };
  },
});

function renderPermissionBadges(
  value: unknown,
  permissions: PermissionDTO[],
) {
  const ids = Array.isArray(value) ? value : [];
  const labels = ids.map((id) => {
    const permission = permissions.find(
      (item) => item.id?.toString() === id?.toString(),
    );
    return {
      id: String(id),
      name: permission?.name ?? String(id),
    };
  });

  if (labels.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  const visible = labels.slice(0, 2);
  const hiddenCount = labels.length - visible.length;

  return (
    <TooltipWrapper content={labels.map(({ name }) => name).join(", ")}>
      <div className="flex min-w-0 flex-nowrap items-center gap-1 overflow-hidden">
        {visible.map(({ id, name }) => (
          <Badge
            key={id}
            variant="secondary"
            className="max-w-[130px] shrink truncate text-xs"
          >
            {name}
          </Badge>
        ))}
        {hiddenCount > 0 && (
          <Badge variant="outline" className="shrink-0 text-xs">
            +{hiddenCount}
          </Badge>
        )}
      </div>
    </TooltipWrapper>
  );
}

export default function RoleManagementPage() {
  const table = useProTable(roleTableApi, entityConfig.schema);
  const navigate = useNavigate();
  const { activeRole } = usePermissions();
  const [viewingRole, setViewingRole] = useState<RoleDTO | null>(null);
  const [deletingRole, setDeletingRole] = useState<RoleDTO | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const normalizedRole = normalizeRole(activeRole);
  const isReadOnly = Boolean(table.permission?.canRead)
    && !table.permission?.canCreate
    && !table.permission?.canUpdate
    && !table.permission?.canDelete
    && !table.permission?.canImport
    && !table.permission?.canExport;
  const browseMode = normalizedRole === STUDENT_ROLE || isReadOnly;
  const tableWithResetFilters = {
    ...table,
    setFilters: (updater: unknown) => {
      table.setPage(0);
      table.setFilters(updater);
    },
    setSearch: (search: string) => {
      table.setPage(0);
      table.setSearch(search);
    },
  };
  const createAction = table.permission?.canCreate ? (
    <PermissionGate permission={table.permission?.keys?.create}>
      <Button type="button" onClick={() => navigate("/roles/create")}>
        <Plus />
        Create
      </Button>
    </PermissionGate>
  ) : undefined;
  const viewingPermissions = (viewingRole?.permissionIds ?? [])
    .map((id) =>
      (table.relationOptions.permissionIds ?? []).find(
        (permission: PermissionDTO) => permission.id?.toString() === id.toString(),
      ),
    )
    .filter((permission): permission is PermissionDTO => Boolean(permission));

  const confirmDelete = async () => {
    if (!deletingRole?.id) return;
    setDeleteLoading(true);
    try {
      await table.remove(deletingRole.id);
      setDeletingRole(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <MainLayout pathName={{ roles: "Role" }} plainBreadcrumb>
      <div className="flex h-full w-full min-w-0 max-w-full flex-col overflow-x-hidden">
        <div className="mb-5">
          <h1 className="text-2xl font-bold">Role Management</h1>
        </div>
        <ProTable<RoleDTO>
          table={tableWithResetFilters}
          mode={browseMode ? "browse" : "default"}
          hideCreate
          headerActions={createAction}
          browseActions={createAction}
          browseRowActions
          actionsColumnWidth={180}
          renderRowActions={(row) => (
            <div className="flex items-center gap-1">
              <PermissionGate permission={table.permission?.keys?.read}>
                <ActionButton
                  onClick={() => setViewingRole(row)}
                  tooltip="View"
                  icon={<Eye size={14} />}
                />
              </PermissionGate>
              <PermissionGate permission={table.permission?.keys?.update}>
                <ActionButton
                  onClick={() => navigate(`/roles/${row.id}/edit`)}
                  tooltip="Edit"
                  icon={<Pen size={14} />}
                />
              </PermissionGate>
              <PermissionGate permission={table.permission?.keys?.create}>
                <ActionButton
                  onClick={() => navigate(`/roles/${row.id}/clone`)}
                  tooltip="Clone"
                  icon={<Copy size={14} />}
                />
              </PermissionGate>
              <PermissionGate permission={table.permission?.keys?.delete}>
                <ActionButton
                  onClick={() => setDeletingRole(row)}
                  tooltip="Delete"
                  icon={<Trash2 size={14} />}
                />
              </PermissionGate>
            </div>
          )}
          renderCell={(row, field) =>
            field.name === "permissionIds"
              ? renderPermissionBadges(
                  row.permissionIds,
                  table.relationOptions.permissionIds ?? [],
                )
              : undefined
          }
          renderCard={(props) => (
            <CardItem
              {...props}
              visibleFields={props.visibleFields.map((field) =>
                field.name === "permissionIds"
                  ? {
                      ...field,
                      renderCell: (value) =>
                        renderPermissionBadges(
                          value,
                          props.relationOptions.permissionIds ?? [],
                        ),
                    }
                  : field,
              )}
            />
          )}
        />
        <Sheet
          open={Boolean(viewingRole)}
          onOpenChange={(open) => {
            if (!open) setViewingRole(null);
          }}
        >
          <SheetContent side="right" className="flex w-full flex-col sm:max-w-xl">
            <SheetHeader className="border-b">
              <SheetTitle className="flex items-center gap-2">
                {viewingRole?.name ?? "Role details"}
                {viewingRole && (
                  <Badge variant={viewingRole.isSystem ? "default" : "secondary"}>
                    {viewingRole.isSystem ? "System" : "Custom"}
                  </Badge>
                )}
              </SheetTitle>
              <SheetDescription>Role details and assigned permissions.</SheetDescription>
            </SheetHeader>
            {viewingRole && (
              <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
                <div className="grid gap-1">
                  <span className="text-xs font-medium text-muted-foreground">Description</span>
                  <p className="text-sm">{viewingRole.description || "—"}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Status</span>
                  <Badge variant={viewingRole.isActive ? "default" : "secondary"}>
                    {viewingRole.isActive ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Users</span>
                  <span className="text-sm tabular-nums">{viewingRole.userCount ?? 0}</span>
                </div>
                <div className="grid gap-2">
                  <span className="text-xs font-medium text-muted-foreground">Permissions</span>
                  {viewingPermissions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {viewingPermissions.map((permission) => (
                        <Badge key={permission.id} variant="secondary">
                          {permission.name}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    <span className="text-sm text-muted-foreground">No permissions assigned.</span>
                  )}
                </div>
              </div>
            )}
          </SheetContent>
        </Sheet>
        <ConfirmDeleteModal
          open={Boolean(deletingRole)}
          onOpenChange={(open) => {
            if (!open) setDeletingRole(null);
          }}
          onConfirm={confirmDelete}
          title="Delete Role"
          description={`Are you sure you want to delete "${deletingRole?.name ?? "this role"}"? This action cannot be undone.`}
          loading={deleteLoading}
        />
      </div>
    </MainLayout>
  );
}
