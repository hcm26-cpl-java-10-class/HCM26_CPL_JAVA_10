import { permissionApi, roleApi } from "@/api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { PermissionDTO } from "@/types/features/rbac/permission";
import type { RoleDTO } from "@/types/features/rbac/role";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, ChevronDown, ChevronRight, Copy, FileText, Loader2, Save, Search } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useLocation, useNavigate, useParams } from "react-router-dom";

type RoleFormMode = "create" | "edit" | "clone";
type PermissionFilter = "all" | "selected" | "unselected";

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
  const [isActive, setIsActive] = useState(role?.isActive ?? true);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState(
    () => [...new Set(initialPermissionIds.map(String))],
  );
  const [permissionSearch, setPermissionSearch] = useState("");
  const [permissionFilter, setPermissionFilter] = useState<PermissionFilter>("all");
  const [collapsedResources, setCollapsedResources] = useState<Set<string>>(
    () => new Set(),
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
  const allExpanded =
    permissionGroups.length > 0 &&
    permissionGroups.every((group) => !collapsedResources.has(group.resource));
  const descriptionWordCount = description.trim()
    ? description.trim().split(/\s+/).length
    : 0;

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

  const togglePermission = (id: string, checked: boolean) => {
    setSelectedPermissionIds((current) => {
      if (checked) return current.includes(id) ? current : [...current, id];
      return current.filter((value) => value !== id);
    });
  };

  const toggleGroup = (group: PermissionGroup, checked: boolean) => {
    const groupIds = group.permissions
      .map((permission) => permission.id)
      .filter((permissionId): permissionId is number => permissionId != null)
      .map(String);
    setSelectedPermissionIds((current) => {
      const next = new Set(current);
      groupIds.forEach((permissionId) => {
        if (checked) next.add(permissionId);
        else next.delete(permissionId);
      });
      return [...next];
    });
  };

  const toggleAllExpanded = () => {
    setCollapsedResources(
      allExpanded
        ? new Set(permissionGroups.map((group) => group.resource))
        : new Set(),
    );
  };

  const clearAll = () => setSelectedPermissionIds([]);

  const filteredGroups = useMemo(() => {
    const query = permissionSearch.trim().toLowerCase();
    return permissionGroups
      .map((group) => {
        const moduleMatches =
          !query ||
          group.label.toLowerCase().includes(query) ||
          group.resource.toLowerCase().includes(query);
        const visiblePermissions = group.permissions.filter((permission) => {
          const permissionIsSelected = selectedIds.has(String(permission.id));
          const matchesFilter =
            permissionFilter === "all" ||
            (permissionFilter === "selected" && permissionIsSelected) ||
            (permissionFilter === "unselected" && !permissionIsSelected);
          const matchesSearch =
            moduleMatches ||
            `${permission.name ?? ""} ${permission.description ?? ""}`
              .toLowerCase()
              .includes(query);
          return matchesFilter && matchesSearch;
        });
        return { ...group, visiblePermissions };
      })
      .filter((group) => group.visiblePermissions.length > 0);
  }, [permissionFilter, permissionGroups, permissionSearch, selectedIds]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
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
                <span className="text-xs tabular-nums text-muted-foreground">
                  {descriptionWordCount} words · {description.length} / 1,000 characters
                </span>
              </div>
              <Textarea
                id="role-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={1000}
                rows={4}
                placeholder="Describe the responsibilities and access scope of this role."
                className="min-w-0 resize-y"
              />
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
              <div className="relative min-w-[min(100%,16rem)] flex-1">
                <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Search module or permission"
                  placeholder="Search module or permission..."
                  value={permissionSearch}
                  onChange={(event) => setPermissionSearch(event.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="flex rounded-lg border p-1" role="group" aria-label="Permission filter">
                {([
                  ["all", "All"],
                  ["selected", "Selected only"],
                  ["unselected", "Unselected"],
                ] as const).map(([value, label]) => (
                  <Button
                    key={value}
                    type="button"
                    size="sm"
                    variant={permissionFilter === value ? "secondary" : "ghost"}
                    aria-pressed={permissionFilter === value}
                    onClick={() => setPermissionFilter(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <Button type="button" variant="outline" size="sm" onClick={toggleAllExpanded}>
                {allExpanded ? <ChevronDown /> : <ChevronRight />}
                {allExpanded ? "Collapse All" : "Expand All"}
              </Button>
              {selectedPermissionCount > 0 && (
                <Button type="button" variant="ghost" size="sm" onClick={clearAll}>
                  Clear All
                </Button>
              )}
            </div>

            {filteredGroups.length === 0 ? (
              <p className="rounded-lg border p-5 text-sm text-muted-foreground">
                No permissions match the current filters.
              </p>
            ) : (
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                {filteredGroups.map((group) => {
                  const groupIds = group.permissions
                    .map((permission) => permission.id)
                    .filter((permissionId): permissionId is number => permissionId != null)
                    .map(String);
                  const groupSelectedCount = groupIds.filter((id) => selectedIds.has(id)).length;
                  const isGroupSelected = groupIds.length > 0 && groupSelectedCount === groupIds.length;
                  const isGroupExpanded = !collapsedResources.has(group.resource);

                  return (
                    <Card key={group.resource} className="min-w-0 gap-0 overflow-hidden py-0 shadow-none">
                      <CardHeader className="flex grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b bg-muted/30 px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7 shrink-0"
                            aria-label={`${isGroupExpanded ? "Collapse" : "Expand"} ${group.label}`}
                            onClick={() => setCollapsedResources((current) => {
                              const next = new Set(current);
                              if (next.has(group.resource)) next.delete(group.resource);
                              else next.add(group.resource);
                              return next;
                            })}
                          >
                            {isGroupExpanded ? <ChevronDown /> : <ChevronRight />}
                          </Button>
                          <div className="min-w-0">
                            <CardTitle className="truncate text-sm">{group.label}</CardTitle>
                            <CardDescription className="text-xs">
                              {groupSelectedCount} / {group.permissions.length} selected
                            </CardDescription>
                          </div>
                        </div>
                        <Label className="flex shrink-0 items-center gap-2 text-xs font-medium">
                          <Checkbox
                            checked={isGroupSelected}
                            onCheckedChange={(checked) => toggleGroup(group, checked === true)}
                            aria-label={`Select all permissions in ${group.label}`}
                          />
                          Select All
                        </Label>
                      </CardHeader>
                      {isGroupExpanded && (
                        <CardContent className="grid min-w-0 gap-2 p-4 sm:grid-cols-2">
                          {group.visiblePermissions.map((permission) => {
                            const permissionId = String(permission.id);
                            return (
                              <Label
                                key={permissionId}
                                className="flex min-w-0 cursor-pointer items-start gap-2 rounded-md p-1 text-sm font-normal hover:bg-muted/50"
                              >
                                <Checkbox
                                  checked={selectedIds.has(permissionId)}
                                  onCheckedChange={(checked) =>
                                    togglePermission(permissionId, checked === true)
                                  }
                                  className="mt-0.5"
                                />
                                <span className="min-w-0 break-all font-mono text-xs leading-5">
                                  {permission.name}
                                </span>
                              </Label>
                            );
                          })}
                        </CardContent>
                      )}
                    </Card>
                  );
                })}
              </div>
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
