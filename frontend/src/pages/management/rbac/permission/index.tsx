import { permissionApi } from "@/api";
import ActionButton from "@/components/datatable/common/ActionButton";
import { TooltipWrapper } from "@/components/datatable/common/TooltipWrapper";
import { ProTable } from "@/components/datatable/ProTable";
import { useProTable } from "@/components/datatable/hook/useProTable";
import { MainLayout } from "@/components/layout/MainLayout";
import { PermissionGate } from "@/components/PermissionGate";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RbacTextarea } from "@/pages/management/rbac/components/RbacTextarea";
import { Combobox, type ComboboxOption } from "@/pages/management/rbac/components/combobox";
import { usePermissions } from "@/hooks/usePermissions";
import { useQuery } from "@tanstack/react-query";
import {
  auditableFieldsSchema,
  type EntityConfig,
  type EntitySchema,
  type FieldSchema,
  type Pagination,
  type EntityCardRendererProps,
} from "@/types";
import type { PageResponse } from "@/types/common/pageable";
import type {
  PermissionDTO,
  PermissionFilter,
} from "@/types/features/rbac/permission";
import { normalizeRole, STUDENT_ROLE } from "@/utils/rbac.utils";
import { Copy, Plus } from "lucide-react";
import { useState, type ClipboardEvent, type FormEvent } from "react";

const PERMISSION_NAME_MAX_LENGTH = 100;
const PERMISSION_RESOURCE_MAX_LENGTH = 50;
const PERMISSION_ACTION_MAX_LENGTH = 50;
const PERMISSION_DESCRIPTION_MAX_LENGTH = 255;
const PERMISSION_TOKEN_PATTERN = /^[A-Z0-9_]+$/;

const ACTION_SUGGESTIONS = [
  "CREATE",
  "READ",
  "UPDATE",
  "DELETE",
  "IMPORT",
  "EXPORT",
] as const;

const actionBadgeStyles: Record<string, string> = {
  CREATE: "border-green-200 bg-green-100 text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-300",
  READ: "border-blue-200 bg-blue-100 text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-300",
  UPDATE: "border-orange-200 bg-orange-100 text-orange-800 dark:border-orange-800 dark:bg-orange-950 dark:text-orange-300",
  DELETE: "border-red-200 bg-red-100 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-300",
};

function normalizePermissionToken(value: string) {
  return value.trim().toUpperCase();
}

function makePermissionName(resource: string, action: string) {
  const normalizedResource = normalizePermissionToken(resource);
  const normalizedAction = normalizePermissionToken(action);
  return [normalizedResource, normalizedAction].filter(Boolean).join("_");
}

function getPastedValue<T extends HTMLInputElement | HTMLTextAreaElement>(
  event: ClipboardEvent<T>,
  currentValue: string,
  maxLength: number,
  normalize: (value: string) => string = (value) => value,
) {
  event.preventDefault();
  const { currentTarget } = event;
  const start = currentTarget.selectionStart ?? currentValue.length;
  const end = currentTarget.selectionEnd ?? start;
  const pasted = event.clipboardData.getData("text");
  return normalize(
    `${currentValue.slice(0, start)}${pasted}${currentValue.slice(end)}`,
  ).slice(0, maxLength);
}

function getActionBadgeStyle(action: string) {
  if (actionBadgeStyles[action]) return actionBadgeStyles[action];
  if (["EXPORT", "APPROVE"].includes(action)) {
    return "border-violet-200 bg-violet-100 text-violet-800 dark:border-violet-800 dark:bg-violet-950 dark:text-violet-300";
  }
  return "border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300";
}

const permissionSchema: EntitySchema = {
  entityName: "permission",
  idField: "id",
  fields: [
    {
      name: "name",
      label: "Name",
      type: "text",
      sortable: true,
      filterable: true,
      filterType: "text",
      required: true,
      bold: true,
      width: 340,
      minWidth: 280,
      renderCell: (value) => {
        const name = String(value ?? "—");
        return (
          <TooltipWrapper content={name}>
            <span className="block whitespace-normal break-all font-semibold">
              {name}
            </span>
          </TooltipWrapper>
        );
      },
    },
    {
      name: "description",
      label: "Description",
      type: "textarea",
      sortable: true,
    },
    {
      name: "resource",
      label: "Resource",
      type: "text",
      sortable: true,
      filterable: true,
      filterType: "text",
      width: 180,
      renderCell: (value) => (
        <Badge
          variant="outline"
          className="max-w-full truncate border-indigo-200 bg-indigo-50 font-mono text-xs text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
        >
          {String(value ?? "—")}
        </Badge>
      ),
    },
    {
      name: "action",
      label: "Action",
      type: "text",
      sortable: true,
      filterable: true,
      filterType: "text",
      width: 130,
      renderCell: (value) => {
        const action = String(value ?? "—").toUpperCase();
        return (
          <Badge
            variant="outline"
            className={`font-mono text-xs ${getActionBadgeStyle(action)}`}
          >
            {action}
          </Badge>
        );
      },
    },
    {
      name: "isActive",
      label: "Status",
      type: "boolean",
      sortable: true,
      filterable: true,
      filterType: "boolean",
      width: 110,
      booleanLabels: {
        true: "Active",
        false: "Inactive",
        trueColor: "bg-blue-500 text-white",
        falseColor: "bg-red-500 text-white",
      },
    },
    ...(auditableFieldsSchema.filter(
      (field) => field.name !== "isActive",
    ) as FieldSchema[]),
  ],
};

export const entityConfig: EntityConfig = {
  name: "Permission",
  path: "/permissions",
  api: permissionApi,
  schema: permissionSchema,
};

type PermissionTableFilter = PermissionFilter & { name?: string };

const permissionTableApi = Object.assign({}, permissionApi, {
  getPage: async (
    pagination: Pagination,
    search?: string,
    filter?: PermissionTableFilter,
  ): Promise<PageResponse<PermissionDTO>> => {
    const { name, ...serverFilters } = filter ?? { ids: [] };
    const nameQuery = name?.trim().toLowerCase();
    if (!nameQuery) {
      return permissionApi.getPage(pagination, search, serverFilters);
    }

    const response = await permissionApi.getPage(
      { ...pagination, page: 0, size: 9999 },
      search,
      serverFilters,
    );
    const matchingPermissions = response.content.filter((permission) =>
      permission.name?.toLowerCase().includes(nameQuery),
    );
    const page = Math.max(0, pagination.page ?? 0);
    const size = Math.max(1, pagination.size ?? 10);
    const content = matchingPermissions.slice(page * size, (page + 1) * size);
    const totalPages = Math.ceil(matchingPermissions.length / size);

    return {
      ...response,
      content,
      items: content,
      page,
      size,
      totalElements: matchingPermissions.length,
      totalPages,
      hasNext: page + 1 < totalPages,
      hasPrevious: page > 0,
    };
  },
});

export default function PermissionManagementPage() {
  const table = useProTable(permissionTableApi, entityConfig.schema);
  const { activeRole } = usePermissions();
  const [cloneSource, setCloneSource] = useState<PermissionDTO | null>(null);
  const [resourceFilter, setResourceFilter] = useState("");
  const permissionsForValidationQuery = useQuery({
    queryKey: ["permission", "name-validation"],
    queryFn: async () =>
      (await permissionApi.getPage({ page: 0, size: 9999 })).content,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const isReadOnly =
    Boolean(table.permission?.canRead) &&
    !table.permission?.canCreate &&
    !table.permission?.canUpdate &&
    !table.permission?.canDelete &&
    !table.permission?.canImport &&
    !table.permission?.canExport;
  const browseMode =
    normalizeRole(activeRole) === STUDENT_ROLE || isReadOnly;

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
  const resourceOptions: ComboboxOption[] = [...new Set((permissionsForValidationQuery.data ?? [])
    .map((permission) => permission.resource?.trim().toUpperCase())
    .filter((value): value is string => Boolean(value)))].sort().map((value) => ({ value, label: value }));
  const filterOptions: ComboboxOption[] = [{ value: "", label: "All Resources" }, ...resourceOptions];

  const createAction = table.permission?.canCreate ? (
    <PermissionGate permission={table.permission?.keys?.create}>
      <Button
        type="button"
        onClick={() => {
          setCloneSource(null);
          table.openCreate();
        }}
      >
        <Plus />
        Create
      </Button>
    </PermissionGate>
  ) : undefined;

  return (
    <MainLayout pathName={{ permissions: "Permission" }}>
      <div className="permission-card-grid-scope w-full min-w-0 max-w-full">
        <style>{`
          .permission-card-grid-scope > .grid {
            width: 100%;
            max-width: 100%;
            min-width: 0;
            grid-template-columns: minmax(0, 1fr);
          }
          .permission-card-grid-scope > .grid > .grid.items-center.gap-2.w-full {
            display: flex;
            min-width: 0;
            flex-wrap: wrap;
            align-items: flex-start;
            justify-content: space-between;
          }
          .permission-card-grid-scope > .grid > .grid.items-center.gap-2.w-full > div:first-child {
            display: flex;
            min-width: 0;
            flex: 1 1 38rem;
            flex-flow: row wrap;
            align-items: center;
            justify-content: flex-start;
          }
          .permission-card-grid-scope > .grid > .grid.items-center.gap-2.w-full > div:last-child {
            display: flex;
            min-width: 0;
            max-width: 100%;
            flex: 0 1 auto;
            flex-flow: row wrap;
            align-items: center;
            justify-content: flex-end;
          }
          .permission-card-grid-scope .permission-resource-filter {
            width: 12rem;
            min-width: 10rem;
            max-width: 100%;
            flex: 0 1 12rem;
          }
          .permission-card-grid-scope .grid.gap-3.p-3.overflow-y-auto {
            grid-template-columns: minmax(0, 1fr);
            width: 100%;
            max-width: 100%;
            min-width: 0;
          }
          @media (min-width: 768px) {
            .permission-card-grid-scope .grid.gap-3.p-3.overflow-y-auto {
              grid-template-columns: repeat(2, minmax(0, 1fr));
            }
          }
          @media (min-width: 1536px) {
            .permission-card-grid-scope .grid.gap-3.p-3.overflow-y-auto {
              grid-template-columns: repeat(3, minmax(0, 1fr));
            }
          }
          .permission-card-grid-scope .grid.gap-3.p-3.overflow-y-auto > div {
            min-width: 0;
            width: 100%;
            max-width: 100%;
          }
        `}</style>
      <ProTable<PermissionDTO>
        table={tableWithResetFilters}
        extraHeaderActions={(
          <div className="permission-resource-filter">
            <Combobox
              options={filterOptions}
              value={resourceFilter}
              onValueChange={(value) => {
                setResourceFilter(value);
                table.setPage(0);
                table.setFilters((current: PermissionTableFilter) => ({ ...current, resource: value || undefined }));
              }}
              placeholder="All Resources"
              searchPlaceholder="Search resources..."
              aria-label="Filter permissions by resource"
            />
          </div>
        )}
        mode={browseMode ? "browse" : "default"}
        hideActions={browseMode}
        hideCreate
        headerActions={createAction}
        browseActions={createAction}
        renderCard={renderPermissionCard}
        renderExtraRowActions={(row) => (
          <PermissionGate permission={table.permission?.keys?.create}>
            <ActionButton
              onClick={() => {
                setCloneSource(row);
                table.openCreate();
              }}
              tooltip="Clone"
              icon={<Copy size={14} />}
            />
          </PermissionGate>
        )}
        renderFormModal={(props) => {
          const initial = props.initial ?? cloneSource;
          const mode = props.initial ? "edit" : cloneSource ? "clone" : "create";
          return (
            <PermissionFormDrawer
              key={`${props.open ? "open" : "closed"}-${mode}-${initial?.id ?? "new"}`}
              open={props.open}
              mode={mode}
              initial={initial}
              isSubmitting={props.isSubmitting}
              existingPermissions={permissionsForValidationQuery.data ?? []}
              resourceOptions={resourceOptions}
              permissionNamesReady={
                permissionsForValidationQuery.isSuccess &&
                !permissionsForValidationQuery.isFetching
              }
              permissionNamesError={permissionsForValidationQuery.error}
              onRetryPermissionNames={() => {
                void permissionsForValidationQuery.refetch();
              }}
              onClose={(open) => {
                if (!open) setCloneSource(null);
                props.onClose(open);
              }}
              onSubmit={props.onSubmit}
            />
          );
        }}
      />
      </div>
    </MainLayout>
  );
}

function renderPermissionCard({
  row,
  index,
  idField,
  isSelected,
  selectable,
  showIndex,
  showActions,
  onSelect,
  renderRowActions,
}: EntityCardRendererProps) {
  const action = String(row.action ?? "").toUpperCase();

  return (
    <Card className="flex h-full min-w-0 w-full max-w-full flex-col overflow-hidden">
      <CardHeader className="min-w-0 gap-3 p-4">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {selectable && (
              <Checkbox
                checked={isSelected}
                onCheckedChange={() => onSelect(row[idField])}
                aria-label={`Select permission ${row.name ?? ""}`}
              />
            )}
            {showIndex && <span className="text-xs text-muted-foreground">#{index + 1}</span>}
          </div>
          <div className="flex shrink-0 flex-wrap justify-end gap-1">
            {row.resource && (
              <Badge variant="outline" className="max-w-full border-indigo-200 bg-indigo-50 font-mono text-xs text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                {row.resource}
              </Badge>
            )}
            {action && (
              <Badge variant="outline" className={`font-mono text-xs ${getActionBadgeStyle(action)}`}>
                {action}
              </Badge>
            )}
          </div>
        </div>
        <h3 className="min-w-0 break-words [overflow-wrap:anywhere] text-base font-semibold leading-snug">
          {row.name || "Unnamed permission"}
        </h3>
      </CardHeader>
      <CardContent className="min-w-0 flex-1 px-4 pb-4">
        <p className="break-words [overflow-wrap:anywhere] text-sm text-muted-foreground">
          {row.description || "No description provided."}
        </p>
      </CardContent>
      {showActions && (
        <CardFooter className="mt-auto min-w-0 justify-end gap-1 border-t px-4 py-3">
          {renderRowActions?.(row)}
        </CardFooter>
      )}
    </Card>
  );
}

function PermissionFormDrawer({
  open,
  mode,
  initial,
  isSubmitting,
  existingPermissions,
  resourceOptions,
  permissionNamesReady,
  permissionNamesError,
  onRetryPermissionNames,
  onClose,
  onSubmit,
}: {
  open: boolean;
  mode: "create" | "edit" | "clone";
  initial: PermissionDTO | null;
  isSubmitting: boolean;
  existingPermissions: PermissionDTO[];
  resourceOptions: ComboboxOption[];
  permissionNamesReady: boolean;
  permissionNamesError: unknown;
  onRetryPermissionNames: () => void;
  onClose: (open: boolean) => void;
  onSubmit: (data: Record<string, unknown>) => void;
}) {
  const [name, setName] = useState(
    String(initial?.name ?? "").slice(0, PERMISSION_NAME_MAX_LENGTH),
  );
  const [resource, setResource] = useState(
    String(initial?.resource ?? "").slice(0, PERMISSION_RESOURCE_MAX_LENGTH),
  );
  const [action, setAction] = useState(
    String(initial?.action ?? "").slice(0, PERMISSION_ACTION_MAX_LENGTH),
  );
  const [description, setDescription] = useState(
    String(initial?.description ?? ""),
  );
  const [descriptionLimitAttempted, setDescriptionLimitAttempted] = useState(false);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [nameEdited, setNameEdited] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>(
    () =>
      mode === "clone"
        ? { name: true }
        : ({} as Record<string, boolean>),
  );
  const [submitted, setSubmitted] = useState(false);
  const canSuggestName = mode !== "edit";
  const actionOptions: ComboboxOption[] = [...new Set([
    ...ACTION_SUGGESTIONS,
    ...existingPermissions.map((permission) => permission.action?.trim().toUpperCase()).filter((value): value is string => Boolean(value)),
  ])].map((value) => ({ value, label: value }));

  const errors: Record<string, string> = {};
  if (!name.trim()) {
    errors.name = "Permission name is required";
  } else if (name.length < 3) {
    errors.name = "Permission name must be at least 3 characters";
  } else if (name.length > PERMISSION_NAME_MAX_LENGTH) {
    errors.name = `Permission name must not exceed ${PERMISSION_NAME_MAX_LENGTH} characters`;
  } else if (!PERMISSION_TOKEN_PATTERN.test(name)) {
    errors.name =
      "Only uppercase letters, numbers, and underscores are allowed";
  } else if (
    permissionNamesReady &&
    existingPermissions.some(
      (permission) =>
        permission.name?.trim().toUpperCase() === name.toUpperCase() &&
        (mode !== "edit" ||
          permission.id?.toString() !== initial?.id?.toString()),
    )
  ) {
    errors.name = "Permission name already exists";
  }

  const validateOptionalToken = (
    field: "resource" | "action",
    value: string,
    required: boolean,
    maxLength: number,
  ) => {
    if (!value.trim()) {
      if (required || field === "resource" || field === "action") {
        errors[field] = field === "resource"
          ? "Resource is required"
          : "Action is required";
      }
      return;
    }
    if (value.length > maxLength) {
      errors[field] =
        `${field === "resource" ? "Resource" : "Action"} must not exceed ${maxLength} characters`;
    } else if (!PERMISSION_TOKEN_PATTERN.test(value)) {
      errors[field] = "Use uppercase letters, numbers, and underscores only. Spaces and special characters are not allowed.";
    }
  };
  validateOptionalToken(
    "resource",
    resource,
    mode !== "edit",
    PERMISSION_RESOURCE_MAX_LENGTH,
  );
  validateOptionalToken(
    "action",
    action,
    mode !== "edit",
    PERMISSION_ACTION_MAX_LENGTH,
  );
  if (descriptionLimitAttempted) {
    errors.description =
      `Description must not exceed ${PERMISSION_DESCRIPTION_MAX_LENGTH} characters`;
  }

  const showError = (field: string) =>
    (touched[field] || submitted || (field === "description" && descriptionLimitAttempted)) && errors[field]
      ? errors[field]
      : undefined;
  const saveDisabled =
    isSubmitting ||
    !permissionNamesReady ||
    Object.keys(errors).length > 0;

  const markTouched = (field: string) =>
    setTouched((current) => ({ ...current, [field]: true }));

  const updateSuggestedName = (nextResource: string, nextAction: string) => {
    if (canSuggestName && !nameEdited) {
      const suggestedName =
        nextResource.trim() && nextAction.trim()
          ? makePermissionName(nextResource, nextAction)
          : "";
      setName(suggestedName.slice(0, PERMISSION_NAME_MAX_LENGTH));
      markTouched("name");
    }
  };

  const updateResource = (value: string) => {
    const normalized = normalizePermissionToken(value).slice(
      0,
      PERMISSION_RESOURCE_MAX_LENGTH,
    );
    setResource(normalized);
    markTouched("resource");
    updateSuggestedName(normalized, action);
  };

  const updateAction = (value: string) => {
    const normalized = normalizePermissionToken(value).slice(
      0,
      PERMISSION_ACTION_MAX_LENGTH,
    );
    setAction(normalized);
    markTouched("action");
    updateSuggestedName(resource, normalized);
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (saveDisabled) return;
    onSubmit({
      name,
      resource,
      action,
      description: description.trim(),
      isActive,
    });
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose(false);
      }}
    >
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-2xl">
        <SheetHeader className="border-b">
          <SheetTitle>
            {mode === "edit"
              ? "Edit Permission"
              : mode === "clone"
                ? "Clone Permission"
                : "Create Permission"}
          </SheetTitle>
          <SheetDescription>
            Define the permission name, resource, action, and status.
          </SheetDescription>
        </SheetHeader>

        {open && (
          <form
            onSubmit={submit}
            className="flex min-h-0 flex-1 flex-col"
            noValidate
          >
            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4 pb-20">
              <div className="space-y-2">
                <Label htmlFor="permission-name">
                  Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="permission-name"
                  value={name}
                  onChange={(event) => {
                    setName(
                      normalizePermissionToken(event.target.value).slice(
                        0,
                        PERMISSION_NAME_MAX_LENGTH,
                      ),
                    );
                    setNameEdited(true);
                    markTouched("name");
                  }}
                  onBlur={() => markTouched("name")}
                  onPaste={(event) => {
                    setName(
                      getPastedValue(
                        event,
                        name,
                        PERMISSION_NAME_MAX_LENGTH,
                        normalizePermissionToken,
                      ),
                    );
                    setNameEdited(true);
                    markTouched("name");
                  }}
                  maxLength={PERMISSION_NAME_MAX_LENGTH}
                  placeholder="E.g. LESSON_PROGRESS_CREATE"
                  aria-invalid={Boolean(showError("name"))}
                  className={showError("name") ? "border-red-500 focus-visible:ring-red-500" : ""}
                  required
                />
                <p className="text-xs tabular-nums text-muted-foreground">
                  {name.length} / {PERMISSION_NAME_MAX_LENGTH}
                </p>
                {showError("name") && (
                  <p className="text-sm text-red-600" role="alert">
                    {showError("name")}
                  </p>
                )}
                {Boolean(permissionNamesError) && (
                  <div className="flex flex-wrap items-center gap-2 text-sm text-red-600">
                    <span>Unable to verify permission name uniqueness.</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={onRetryPermissionNames}
                    >
                      Retry
                    </Button>
                  </div>
                )}
                {!permissionNamesReady && !Boolean(permissionNamesError) && (
                  <p className="text-xs text-muted-foreground" role="status">
                    Checking existing permission names...
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="permission-resource">
                  Resource <span className="text-destructive">*</span>
                </Label>
                <Combobox
                  options={resourceOptions}
                  value={resource}
                  onValueChange={updateResource}
                  allowCustom
                  placeholder="Select or type a resource..."
                  searchPlaceholder="Search or type a resource..."
                  invalid={Boolean(showError("resource"))}
                  aria-label="Permission resource"
                />
                <p className="text-xs tabular-nums text-muted-foreground">
                  {resource.length} / {PERMISSION_RESOURCE_MAX_LENGTH}
                </p>
                {showError("resource") && (
                  <p className="text-sm text-red-600" role="alert">
                    {showError("resource")}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="permission-action">
                  Action <span className="text-destructive">*</span>
                </Label>
                <Combobox
                  options={actionOptions}
                  value={action}
                  onValueChange={updateAction}
                  allowCustom
                  placeholder="Select or type an action..."
                  searchPlaceholder="Search or type an action..."
                  invalid={Boolean(showError("action"))}
                  aria-label="Permission action"
                />
                <p className="text-xs tabular-nums text-muted-foreground">
                  {action.length} / {PERMISSION_ACTION_MAX_LENGTH}
                </p>
                {showError("action") && (
                  <p className="text-sm text-red-600" role="alert">
                    {showError("action")}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="permission-description">Description</Label>
                <RbacTextarea
                  id="permission-description"
                  value={description}
                  characterLimit={PERMISSION_DESCRIPTION_MAX_LENGTH}
                  onLimitAttempt={setDescriptionLimitAttempted}
                  onValueClamp={setDescription}
                  onChange={(event) => setDescription(event.target.value)}
                  onBlur={() => markTouched("description")}
                  placeholder="Describe what this permission allows."
                  aria-invalid={Boolean(showError("description"))}
                  className={`w-full h-28 max-h-28 min-h-28 resize-none [field-sizing:fixed] overflow-y-auto overflow-x-hidden break-words ${showError("description") ? "border-destructive focus-visible:ring-destructive" : ""}`}
                />
                <p className={`text-xs tabular-nums ${showError("description") ? "text-destructive" : "text-muted-foreground"}`}>
                  {description.length} / {PERMISSION_DESCRIPTION_MAX_LENGTH}
                </p>
                {showError("description") && (
                  <p className="text-sm text-red-600" role="alert">
                    {showError("description")}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3">
                <Label htmlFor="permission-status">Status</Label>
                <Switch
                  id="permission-status"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                />
                <span className="text-sm font-medium">
                  {isActive ? "Active" : "Inactive"}
                </span>
              </div>
            </div>

            <SheetFooter className="border-t bg-background sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => onClose(false)}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saveDisabled}>
                {isSubmitting ? "Saving..." : "Save"}
              </Button>
            </SheetFooter>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
