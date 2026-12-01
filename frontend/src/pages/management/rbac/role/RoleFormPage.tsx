import { permissionApi, roleApi } from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MultiCombobox } from "@/pages/management/rbac/components/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { RbacTextarea } from "@/pages/management/rbac/components/RbacTextarea";
import type { PermissionDTO } from "@/types/features/rbac/permission";
import type { RoleDTO } from "@/types/features/rbac/role";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, Copy, FileText, Loader2, Save, X } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useLocation, useNavigate, useParams } from "react-router-dom";

type RoleFormMode = "create" | "edit" | "clone";
interface PermissionGroup {
  resource: string;
  label: string;
  permissions: PermissionDTO[];
}

function getGroupLabel(resource: string) {
  const title = resource
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
  return /management$/i.test(title) ? title : `${title} Management`;
}

function getRoleFormMode(pathname: string): RoleFormMode {
  if (pathname.endsWith("/clone")) return "clone";
  if (pathname.endsWith("/edit")) return "edit";
  return "create";
}

export default function RoleFormPage() {
  const { id } = useParams<{ id: string }>();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const mode = getRoleFormMode(pathname);

  const permissionsQuery = useQuery({
    queryKey: ["role-form-permissions"],
    queryFn: async () =>
      (await permissionApi.getPage({ page: 0, size: 9999 })).content,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const roleQuery = useQuery({
    queryKey: ["role-form", id],
    queryFn: () => roleApi.getById(id!),
    enabled: Boolean(id),
    retry: false,
  });
  const rolePermissionsQuery = useQuery({
    queryKey: ["role-form-permissions", id],
    queryFn: () => roleApi.getPermissionIds(id!),
    enabled: Boolean(id),
    retry: false,
  });

  const pathName = {
    roles: "Role",
    create: "Create",
    edit: "Edit",
    clone: "Clone",
  };
  const pageTitle =
    mode === "edit" ? "Edit Role" : mode === "clone" ? "Clone Role" : "Create Role";
  const isLoading =
    permissionsQuery.isLoading ||
    (mode !== "create" && (roleQuery.isLoading || rolePermissionsQuery.isLoading));
  const queryError =
    permissionsQuery.error ?? roleQuery.error ?? rolePermissionsQuery.error;
  const isReady =
    permissionsQuery.isSuccess &&
    (mode === "create" || (roleQuery.isSuccess && rolePermissionsQuery.isSuccess));

  return (
    <MainLayout pathName={pathName}>
      <section className="mx-auto grid min-w-0 w-full max-w-5xl grid-cols-1 gap-5 pb-2">
        <header className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-indigo-200/70 bg-gradient-to-r from-indigo-50 via-background to-sky-50 p-4 shadow-sm dark:border-indigo-900/60 dark:from-indigo-950/50 dark:to-sky-950/30 sm:p-5">
          <div className="flex min-w-0 flex-[1_1_16rem] items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200">
              {mode === "clone" ? <Copy className="size-5" aria-hidden /> : <FileText className="size-5" aria-hidden />}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300">Role Management</p>
              <h1 className="mt-1 break-words text-xl font-semibold tracking-tight sm:text-2xl">{pageTitle}</h1>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {mode === "edit"
                  ? "Update the role details and permissions."
                  : mode === "clone"
                    ? "Create a new role using these permissions as a starting point."
                    : "Create a role and define its access scope."}
              </p>
            </div>
          </div>
        </header>

        {isLoading ? (
          <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground" role="status">
            Loading role permissions...
          </div>
        ) : queryError ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertTitle>Unable to load role form</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>{queryError instanceof Error ? queryError.message : "The role form data could not be loaded."}</span>
              <Button variant="outline" size="sm" onClick={() => {
                void permissionsQuery.refetch();
                if (id) {
                  void roleQuery.refetch();
                  void rolePermissionsQuery.refetch();
                }
              }}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        ) : isReady && permissionsQuery.data ? (
          <RoleEditor
            mode={mode}
            role={roleQuery.data}
            initialPermissionIds={rolePermissionsQuery.data ?? []}
            permissions={permissionsQuery.data}
            onCancel={() => navigate("/roles")}
            onSaved={() => {
              void queryClient.invalidateQueries({ queryKey: ["role"] });
              navigate("/roles");
            }}
          />
        ) : null}
      </section>
    </MainLayout>
  );
}

function RoleEditor({
  mode,
  role,
  initialPermissionIds,
  permissions,
  onCancel,
  onSaved,
}: {
  mode: RoleFormMode;
  role?: RoleDTO;
  initialPermissionIds: number[];
  permissions: PermissionDTO[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(() =>
    mode === "clone" && role?.name ? `Copy of ${role.name}` : role?.name ?? "",
  );
  const [description, setDescription] = useState(role?.description ?? "");
  const [descriptionLimitAttempted, setDescriptionLimitAttempted] = useState(false);
  const [isActive, setIsActive] = useState(role?.isActive ?? true);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState(
    () => [...new Set(initialPermissionIds.map(String))],
  );
  const [nameError, setNameError] = useState("");
  const [saveError, setSaveError] = useState("");

  const isSystemRole = mode === "edit" && role?.isSystem === true;
  const selectedIds = useMemo(
    () => new Set(selectedPermissionIds),
    [selectedPermissionIds],
  );
  const permissionGroups = useMemo(() => {
    const groups = new Map<string, PermissionGroup>();
    for (const permission of permissions) {
      if (permission.id == null) continue;
      const resource = permission.resource?.trim() || "OTHER";
      const group = groups.get(resource) ?? {
        resource,
        label: getGroupLabel(resource),
        permissions: [],
      };
      group.permissions.push(permission);
      groups.set(resource, group);
    }
    return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [permissions]);

  const selectedPermissionCount = selectedPermissionIds.filter((permissionId) =>
    permissionGroups.some((group) =>
      group.permissions.some(
        (permission) => permission.id?.toString() === permissionId,
      ),
    ),
  ).length;
  const descriptionWordCount = description.trim()
    ? description.trim().split(/\s+/).length
    : 0;
  const descriptionError = descriptionLimitAttempted
    ? "Description must not exceed 1,000 characters."
    : "";

  const mutation = useMutation({
    mutationFn: (payload: RoleDTO) =>
      mode === "edit" && role?.id != null
        ? roleApi.update(String(role.id), payload)
        : roleApi.create(payload),
    onSuccess: () => {
      toast.success(
        mode === "edit"
          ? "Role updated successfully."
          : mode === "clone"
            ? "Role cloned successfully."
            : "Role created successfully.",
      );
      onSaved();
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "Unable to save role.";
      setSaveError(message);
      toast.error(message);
    },
  });

  const clearAll = () => setSelectedPermissionIds([]);
  const permissionOptions = useMemo(() => permissionGroups.flatMap((group) =>
    group.permissions.map((permission) => ({
      value: String(permission.id),
      label: permission.name ?? `Permission ${permission.id}`,
      keywords: permission.description ?? "",
      group: `${group.label} (${group.resource})`,
    })),
  ), [permissionGroups]);
  const selectedPermissions = permissions.filter((permission) => selectedIds.has(String(permission.id)));
  const updatePermissionSelection = (next: string[]) => setSelectedPermissionIds([...new Set(next)]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (descriptionError) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setNameError("Name is required.");
      return;
    }
    if (trimmedName.length > 100) {
      setNameError("Name must be 100 characters or fewer.");
      return;
    }

    setNameError("");
    setSaveError("");
    mutation.mutate({
      name: trimmedName,
      description: description.trim(),
      isActive,
      permissionIds: selectedPermissionIds.map(Number),
    });
  };

  const typeLabel = isSystemRole ? "System" : "Custom";
  const statusLabel = isActive ? "Active" : "Inactive";

  return (
    <form onSubmit={submit} noValidate aria-busy={mutation.isPending} className="grid min-w-0 grid-cols-1 gap-5">
      {saveError && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertTitle>Unable to save role</AlertTitle>
          <AlertDescription>{saveError}</AlertDescription>
        </Alert>
      )}

      <fieldset disabled={mutation.isPending} className="grid min-w-0 grid-cols-1 gap-5">
        <Card className="min-w-0 overflow-hidden pt-0">
          <CardHeader className="border-b bg-indigo-50/50 pt-5 dark:bg-indigo-950/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <FileText className="size-5 text-indigo-600 dark:text-indigo-400" />
                  General information
                </CardTitle>
                <CardDescription className="mt-1">
                  Define the role name, status, and access scope.
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge variant={isSystemRole ? "default" : "secondary"}>{typeLabel}</Badge>
                <Badge variant="outline">{statusLabel}</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-5">
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <div className="grid min-w-0 content-start gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="role-name">
                    Name <span className="text-destructive">*</span>
                  </Label>
                  <span className={`text-xs tabular-nums ${name.length > 100 ? "text-destructive" : "text-muted-foreground"}`}>
                    {name.length} / 100 characters
                  </span>
                </div>
                <Input
                  id="role-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setNameError("");
                  }}
                  maxLength={100}
                  placeholder="E.g. CONTENT_MODERATOR"
                  autoComplete="off"
                  aria-invalid={Boolean(nameError)}
                />
                {nameError && <p className="text-sm text-destructive">{nameError}</p>}
              </div>
              <div className="flex min-h-10 items-center gap-3 rounded-lg border px-3">
                <Label htmlFor="role-status">Status</Label>
                <Switch
                  id="role-status"
                  aria-label="Role status"
                  checked={isActive}
                  onCheckedChange={setIsActive}
                />
                <span className="min-w-16 text-sm font-medium">{statusLabel}</span>
              </div>
            </div>

            <div className="grid min-w-0 content-start gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="role-description">Description</Label>
                <span className={`text-xs tabular-nums ${descriptionError ? "text-destructive" : "text-muted-foreground"}`}>
                  {descriptionWordCount} words · {description.length} / 1,000 characters
                </span>
              </div>
              <RbacTextarea
                id="role-description"
                value={description}
                characterLimit={1000}
                onLimitAttempt={setDescriptionLimitAttempted}
                onValueClamp={setDescription}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Describe the responsibilities and access scope of this role."
                aria-invalid={Boolean(descriptionError)}
                className={`w-full max-w-2xl h-28 max-h-28 min-h-28 resize-none [field-sizing:fixed] overflow-y-auto overflow-x-hidden break-words ${descriptionError ? "border-destructive focus-visible:ring-destructive" : ""}`}
              />
              {descriptionError && <p className="text-sm text-destructive" role="alert">{descriptionError}</p>}
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 overflow-hidden pt-0">
          <CardHeader className="border-b bg-indigo-50/50 pt-5 dark:bg-indigo-950/30">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Permissions</CardTitle>
                <CardDescription className="mt-1">Choose permissions by module.</CardDescription>
              </div>
              <Badge className="text-sm">
                Selected: {selectedPermissionCount} / {permissions.length} permissions
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-[min(100%,18rem)] flex-1">
                <MultiCombobox
                  options={permissionOptions}
                  values={selectedPermissionIds}
                  onValuesChange={updatePermissionSelection}
                  placeholder="Search and select permissions..."
                  searchPlaceholder="Search name, resource, or description..."
                  disabled={mutation.isPending}
                  aria-label="Assigned permissions"
                />
              </div>
              {selectedPermissionCount > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={clearAll}>Clear All</Button>
              )}
            </div>
            {selectedPermissions.length > 0 ? (
              <div className="flex flex-wrap gap-2" aria-label="Selected permissions">
                {selectedPermissions.map((permission) => (
                  <Badge key={permission.id} variant="secondary" className="max-w-full gap-1 py-1">
                    <span className="max-w-64 truncate font-mono text-xs">{permission.name}</span>
                    <button type="button" aria-label={`Remove ${permission.name} permission`}
                      className="rounded-full p-0.5 hover:bg-background/70"
                      onClick={() => updatePermissionSelection(selectedPermissionIds.filter((value) => value !== String(permission.id)))}>
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No permissions assigned.</p>
            )}
          </CardContent>
        </Card>
      </fieldset>

      <div className="sticky bottom-2 z-20 flex justify-end gap-2 rounded-xl border bg-background/95 p-3 shadow-lg backdrop-blur">
        <Button type="button" variant="outline" onClick={onCancel} disabled={mutation.isPending}>
          <ArrowLeft />
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending || !name.trim()}>
          {mutation.isPending ? <Loader2 className="animate-spin" /> : <Save />}
          {mutation.isPending ? "Saving..." : "Save Role"}
        </Button>
      </div>
    </form>
  );
}
