import { departmentApi } from "@/api/features/demo/department.api";
import { PermissionGate } from "@/components/PermissionGate";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { EntityHistoryDialog } from "@/components/audit/EntityHistoryDialog";
import { triggerBlobDownload } from "@/utils/file-download.utils";
import { auditableFieldsSchema, type DepartmentDTO, type EntityConfig, type EntitySchema, type FieldSchema } from "@/types";
import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, ChevronDown, ChevronRight, Download, FileSpreadsheet, History, LoaderCircle, MapPin, MapPinOff, MoreHorizontal, Pencil, Plus, Power, Search, Trash2, Upload, Users } from "lucide-react";
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import type { LocationNode } from "@/types/features/rbac/location";
import { DepartmentEnrollmentDialog } from "./DepartmentEnrollmentDialog";
import { DepartmentMembersDialog } from "./DepartmentMembersDialog";
import { ADMIN_ROLE, normalizeRole } from "@/utils/rbac.utils";
import { usePermissions } from "@/hooks/usePermissions";

function LocationTreeRows({
    nodes,
    selectedId,
    onSelect,
    depth = 0,
}: {
    nodes: LocationNode[];
    selectedId: number | null;
    onSelect: (locationId: number) => void;
    depth?: number;
}) {
    const [expandedIds, setExpandedIds] = useState<Set<number>>(
        () => depth < 2 ? new Set(nodes.map((location) => location.id)) : new Set(),
    );

    const toggleExpanded = (locationId: number) => {
        setExpandedIds((current) => {
            const next = new Set(current);
            if (next.has(locationId)) next.delete(locationId);
            else next.add(locationId);
            return next;
        });
    };

    return (
        <ul className={depth > 0 ? "ml-3 space-y-0.5 border-l border-border pl-2" : "space-y-0.5"}>
            {nodes.map((location) => {
                const hasChildren = Boolean(location.children?.length);
                const isExpanded = expandedIds.has(location.id);
                const isSelected = selectedId === location.id;

                return (
                    <li key={location.id}>
                        <div className="flex min-w-0 items-center gap-1">
                            {hasChildren ? (
                                <button
                                    type="button"
                                    aria-label={`${isExpanded ? "Collapse" : "Expand"} ${location.name}`}
                                    aria-expanded={isExpanded}
                                    onClick={() => toggleExpanded(location.id)}
                                    className="flex size-7 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted"
                                >
                                    {isExpanded
                                        ? <ChevronDown className="size-4" />
                                        : <ChevronRight className="size-4" />}
                                </button>
                            ) : (
                                <span className="size-7 shrink-0" aria-hidden="true" />
                            )}
                            <button
                                type="button"
                                aria-pressed={isSelected}
                                onClick={() => onSelect(location.id)}
                                className={`min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-left text-sm transition-colors ${
                                    isSelected
                                        ? "bg-slate-900 font-medium text-white dark:bg-slate-100 dark:text-slate-900"
                                        : "text-foreground hover:bg-muted"
                                }`}
                                title={location.name}
                            >
                                {location.name}
                            </button>
                        </div>
                        {hasChildren && isExpanded && (
                            <LocationTreeRows
                                nodes={location.children ?? []}
                                selectedId={selectedId}
                                onSelect={onSelect}
                                depth={depth + 1}
                            />
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

function flattenLocationTree(nodes: LocationNode[]): LocationNode[] {
    return nodes.flatMap((location) => [
        location,
        ...flattenLocationTree(location.children ?? []),
    ]);
}

function departmentErrorMessage(error: unknown, fallback: string): string {
    if (axios.isAxiosError<{ message?: string }>(error)) {
        return error.response?.data?.message || fallback;
    }
    return error instanceof Error ? error.message : fallback;
}

function DepartmentPermissionGate({
    permission,
    children,
}: {
    permission: string;
    children: ReactNode;
}) {
    const { user } = usePermissions();
    const roles = [...(user.roles ?? []), user.role ?? ""];
    const isSuperAdmin = roles.some((role) => normalizeRole(role) === ADMIN_ROLE);
    if (!isSuperAdmin) return null;
    return <PermissionGate permission={permission}>{children}</PermissionGate>;
}

const departmentSchema: EntitySchema = {
    entityName: "department",
    idField: "id",
    fields: [
        {
            name: "name", label: "Department Name", type: "text", sortable: true, bold: true,
            validation: { required: true, requiredMessage: "Department name is required", maxLength: 150 },
        },
        {
            name: "code", label: "Department Code", type: "text", sortable: true,
            validation: { required: true, requiredMessage: "Department code is required", maxLength: 50 },
        },
        {
            name: "description", label: "Description", type: "textarea", sortable: false,
            validation: { maxLength: 500 },
        },
        ...(auditableFieldsSchema as FieldSchema[]),
    ],
};

export const entityConfig: EntityConfig = {
    name: "Department",
    path: "/departments",
    api: departmentApi,
    schema: departmentSchema,
};

export default function DepartmentManagementPage() {
    const queryClient = useQueryClient();
    const [editorOpen, setEditorOpen] = useState(false);
    const [editingDepartment, setEditingDepartment] = useState<DepartmentDTO | null>(null);
    const [membersDepartment, setMembersDepartment] = useState<DepartmentDTO | null>(null);
    const [enrollDepartment, setEnrollDepartment] = useState<DepartmentDTO | null>(null);
    const [name, setName] = useState("");
    const [code, setCode] = useState("");
    const [description, setDescription] = useState("");
    const [errors, setErrors] = useState<Partial<Record<"name" | "code" | "description", string>>>({});
    const [departmentPage, setDepartmentPage] = useState(0);
    const [departmentSearch, setDepartmentSearch] = useState("");
    const [selectedLocationId, setSelectedLocationId] = useState<number | null>(null);
    const [unassignedLocationFilter, setUnassignedLocationFilter] = useState(false);
    const [selectedInitial, setSelectedInitial] = useState("");
    const [importDialogOpen, setImportDialogOpen] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [locationId, setLocationId] = useState("");
    const [tenantId, setTenantId] = useState("");
    const [historyDepartment, setHistoryDepartment] = useState<DepartmentDTO | null>(null);

    const departmentsQuery = useQuery({
        queryKey: [
            "department-overview",
            departmentPage,
            departmentSearch,
            selectedLocationId,
            unassignedLocationFilter,
            selectedInitial,
        ],
        queryFn: async () => {
            const response = await departmentApi.getPage({
                page: departmentPage,
                size: 12,
                sort: "name,asc",
            }, departmentSearch.trim() || undefined, {
                ids: [],
                locationId: selectedLocationId ?? undefined,
                unassignedLocation: unassignedLocationFilter || undefined,
                nameInitial: selectedInitial || undefined,
            });
            const departments = await Promise.all(
                response.content.map(async (department) => ({
                    ...department,
                    stats: department.id
                        ? await departmentApi.getStats(department.id)
                        : { members: 0, enrolledCourses: 0, totalUsers: 0 },
                })),
            );
            return {
                departments,
                totalPages: response.totalPages,
                totalElements: response.totalElements,
            };
        },
    });
    const locationTreeQuery = useQuery({
        queryKey: ["department-location-tree"],
        queryFn: departmentApi.getLocationTree,
    });
    const tenantOptionsQuery = useQuery({
        queryKey: ["department-tenant-options"],
        queryFn: departmentApi.getTenantOptions,
    });
    const locationOptions = flattenLocationTree(locationTreeQuery.data ?? []);
    const selectedLocationName = locationOptions.find(
        (location) => location.id === selectedLocationId,
    )?.name;

    const saveMutation = useMutation({
        mutationFn: async (form: DepartmentDTO) => {
            if (editingDepartment?.id !== undefined) {
                return departmentApi.update(String(editingDepartment.id), form);
            }
            return departmentApi.create(form);
        },
        onSuccess: async () => {
            toast.success(editingDepartment ? "Department updated." : "Department created.");
            await queryClient.invalidateQueries({ queryKey: ["department-overview"] });
            setEditorOpen(false);
        },
        onError: (error) => {
            // Backend trả 400 { errors: { field: [msg] } } (vd: "Department code already exists")
            if (axios.isAxiosError(error)) {
                const body = error.response?.data as { message?: string; errors?: Record<string, string[] | string> } | undefined;
                if (body?.errors) {
                    const mapped: typeof errors = {};
                    for (const key of ["name", "code", "description"] as const) {
                        const v = body.errors[key];
                        const msg = Array.isArray(v) ? v[0] : v;
                        if (msg) mapped[key] = msg;
                    }
                    if (Object.keys(mapped).length > 0) {
                        setErrors(mapped);
                        toast.error(body.message || "Please fix the highlighted fields.");
                        return;
                    }
                }
                toast.error(body?.message || "Could not save department.");
                return;
            }
            toast.error(error instanceof Error ? error.message : "Could not save department.");
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (departmentId: number) => departmentApi.delete(String(departmentId)),
        onSuccess: async () => {
            toast.success("Department deleted.");
            await queryClient.invalidateQueries({ queryKey: ["department-overview"] });
        },
        onError: (error) => {
            toast.error(departmentErrorMessage(error, "Could not delete department."));
        },
    });

    const activeMutation = useMutation({
        mutationFn: (department: DepartmentDTO) => {
            if (department.id === undefined) {
                throw new Error("Cannot update a department without an ID.");
            }
            return departmentApi.update(String(department.id), {
                isActive: department.isActive === false,
                version: department.version,
            });
        },
        onSuccess: async (_, department) => {
            toast.success(
                department.isActive === false ? "Department activated." : "Department deactivated.",
            );
            await queryClient.invalidateQueries({ queryKey: ["department-overview"] });
        },
        onError: (error) => {
            toast.error(departmentErrorMessage(error, "Could not update department status."));
        },
    });

    const importMutation = useMutation({
        mutationFn: (file: File) => departmentApi.import(file),
        onSuccess: async (result) => {
            if (result.failureCount > 0) {
                const firstError = result.errors?.[0];
                toast.warning(
                    firstError
                        ? `Import rejected at row ${firstError.rowNumber}: ${firstError.message}`
                        : `Import rejected: ${result.failureCount} invalid row(s).`,
                );
            } else {
                toast.success(`Imported ${result.successCount} department(s).`);
                await queryClient.invalidateQueries({ queryKey: ["department-overview"] });
                setImportDialogOpen(false);
                setImportFile(null);
            }
        },
        onError: (error) => {
            toast.error(departmentErrorMessage(error, "Could not import departments."));
        },
    });

    useEffect(() => {
        if (!editorOpen) return;
        setName(editingDepartment?.name ?? "");
        setCode(editingDepartment?.code ?? "");
        setDescription(editingDepartment?.description ?? "");
        setLocationId(editingDepartment?.locationId ? String(editingDepartment.locationId) : "");
        setTenantId(
            editingDepartment?.tenantId
                ? String(editingDepartment.tenantId)
                : tenantOptionsQuery.data?.length === 1
                    ? String(tenantOptionsQuery.data[0].id)
                    : "",
        );
        setErrors({});
    }, [editorOpen, editingDepartment, tenantOptionsQuery.data]);

    const openCreateDialog = () => {
        setEditingDepartment(null);
        setEditorOpen(true);
    };

    const openEditDialog = (department: DepartmentDTO) => {
        setEditingDepartment(department);
        setEditorOpen(true);
    };

    const submitDepartment = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const trimmedName = name.trim();
        const trimmedCode = code.trim();
        const found: typeof errors = {};
        if (!trimmedName) found.name = "Department name is required";
        else if (trimmedName.length > 150) found.name = "Name must not exceed 150 characters";
        if (!trimmedCode) found.code = "Department code is required";
        else if (trimmedCode.length > 50) found.code = "Code must not exceed 50 characters";
        if (description.trim().length > 500) found.description = "Description must not exceed 500 characters";
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        if (!window.confirm(
            editingDepartment
                ? `Save changes to "${trimmedName}"?`
                : `Create department "${trimmedName}"?`,
        )) {
            return;
        }
        saveMutation.mutate({
            name: trimmedName,
            code: trimmedCode,
            description: description.trim(),
            locationId: locationId ? Number(locationId) : null,
            clearLocation: !locationId,
            tenantId: tenantId ? Number(tenantId) : editingDepartment?.tenantId ?? null,
            isActive: editingDepartment?.isActive ?? true,
            ...(editingDepartment?.version !== undefined ? { version: editingDepartment.version } : {}),
        });
    };

    const confirmDelete = (department: DepartmentDTO) => {
        if (department.id === undefined) return;
        if (window.confirm(
            `Delete department "${department.name}"? Departments with linked users or course enrollments cannot be deleted. Deactivate the department or move its linked records first.`,
        )) {
            deleteMutation.mutate(department.id);
        }
    };

    const exportDepartments = async () => {
        try {
            const file = await departmentApi.exportExcel();
            triggerBlobDownload(file, "departments.xlsx");
            toast.success("Department data exported.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not export departments.");
        }
    };

    const downloadImportTemplate = () => {
        const worksheet = XLSX.utils.aoa_to_sheet([
            ["Name", "Code", "Description", "Location Code", "Tenant Code"],
        ]);
        worksheet["!cols"] = [
            { wch: 30 },
            { wch: 18 },
            { wch: 44 },
            { wch: 22 },
            { wch: 22 },
        ];
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Departments");
        XLSX.writeFile(workbook, "department-import-template.xlsx");
    };

    const submitImport = () => {
        if (!importFile) return;
        const confirmed = window.confirm(
            `Import "${importFile.name}"? The file is validated as a whole; if a row is invalid or duplicated, none of its departments will be imported.`,
        );
        if (confirmed) {
            importMutation.mutate(importFile);
        }
    };

    return (
        <MainLayout pathName={{ departments: "Departments" }}>
            <section className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-sm font-medium text-muted-foreground">ORGANIZATION</p>
                        <h1 className="mt-1 text-3xl font-bold tracking-tight">Department Management</h1>
                        <p className="mt-2 text-sm text-muted-foreground">
                            Manage departments, location assignment and department users.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <DepartmentPermissionGate permission="DEPARTMENT_READ">
                            <Button
                                variant="outline"
                                onClick={() => void exportDepartments()}
                                disabled={departmentsQuery.isLoading}
                            >
                                <Download className="size-4" /> Export Excel
                            </Button>
                        </DepartmentPermissionGate>
                        <DepartmentPermissionGate permission="DEPARTMENT_CREATE">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setImportFile(null);
                                    setImportDialogOpen(true);
                                }}
                                disabled={importMutation.isPending}
                            >
                                {importMutation.isPending
                                    ? <LoaderCircle className="size-4 animate-spin" />
                                    : <Upload className="size-4" />}
                                Import Excel
                            </Button>
                        </DepartmentPermissionGate>
                        <DepartmentPermissionGate permission="DEPARTMENT_CREATE">
                            <Button onClick={openCreateDialog}>
                                <Plus className="size-4" /> New Department
                            </Button>
                        </DepartmentPermissionGate>
                    </div>
                </div>

                <div className="grid items-start gap-5 lg:grid-cols-[minmax(15rem,0.28fr)_minmax(0,1fr)]">
                    <aside className="flex max-h-[45vh] min-h-56 flex-col overflow-hidden rounded-xl border bg-card lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)] lg:min-h-72">
                        <div className="border-b p-4">
                            <div className="flex items-center gap-2">
                                <MapPin className="size-4 text-muted-foreground" />
                                <h2 className="font-semibold">Locations</h2>
                                {locationOptions.length > 0 && (
                                    <span className="ml-auto text-xs text-muted-foreground">
                                        {locationOptions.length}
                                    </span>
                                )}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Select a location to filter departments.
                            </p>
                            <Button
                                variant={selectedLocationId === null && !unassignedLocationFilter ? "secondary" : "ghost"}
                                size="sm"
                                className="mt-3 w-full justify-start"
                                onClick={() => {
                                    setSelectedLocationId(null);
                                    setUnassignedLocationFilter(false);
                                    setDepartmentPage(0);
                                }}
                            >
                                <Building2 className="size-4" />
                                All locations
                            </Button>
                            <Button
                                variant={unassignedLocationFilter ? "secondary" : "ghost"}
                                size="sm"
                                className="mt-1 w-full justify-start"
                                onClick={() => {
                                    setSelectedLocationId(null);
                                    setUnassignedLocationFilter(true);
                                    setDepartmentPage(0);
                                }}
                            >
                                <MapPinOff className="size-4" />
                                Unassigned location
                            </Button>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto p-3">
                            {locationTreeQuery.isLoading ? (
                                <div role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                                    <LoaderCircle className="size-4 animate-spin" /> Loading locations...
                                </div>
                            ) : locationTreeQuery.isError ? (
                                <div role="alert" className="space-y-2 py-2">
                                    <p className="text-sm text-destructive">Could not load locations.</p>
                                    <Button variant="outline" size="sm" onClick={() => void locationTreeQuery.refetch()}>
                                        Try again
                                    </Button>
                                </div>
                            ) : locationTreeQuery.data?.length ? (
                                <LocationTreeRows
                                    nodes={locationTreeQuery.data}
                                    selectedId={selectedLocationId}
                                    onSelect={(id) => {
                                        setSelectedLocationId(id);
                                        setUnassignedLocationFilter(false);
                                        setDepartmentPage(0);
                                    }}
                                />
                            ) : (
                                <p className="py-3 text-sm text-muted-foreground">
                                    No locations configured. Add locations in Location Management.
                                </p>
                            )}
                        </div>
                    </aside>

                    <section className="min-w-0 overflow-hidden rounded-xl border bg-card">
                        <div className="space-y-4 border-b p-4">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                                <div>
                                    <h2 className="text-lg font-semibold">Departments</h2>
                                    <p className="text-sm text-muted-foreground">
                                        {departmentsQuery.data?.totalElements ?? 0} department(s)
                                    </p>
                                </div>
                                {(departmentSearch || selectedInitial || selectedLocationId !== null || unassignedLocationFilter) && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => {
                                            setDepartmentSearch("");
                                            setSelectedInitial("");
                                            setSelectedLocationId(null);
                                            setUnassignedLocationFilter(false);
                                            setDepartmentPage(0);
                                        }}
                                    >
                                        Clear filters
                                    </Button>
                                )}
                            </div>
                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_10rem]">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                    <Input
                                        aria-label="Search departments"
                                        className="pl-9"
                                        placeholder="Search by name or code"
                                        value={departmentSearch}
                                        onChange={(event) => {
                                            setDepartmentSearch(event.target.value);
                                            setDepartmentPage(0);
                                        }}
                                    />
                                </div>
                                <select
                                    aria-label="Filter departments by first letter"
                                    value={selectedInitial}
                                    onChange={(event) => {
                                        setSelectedInitial(event.target.value);
                                        setDepartmentPage(0);
                                    }}
                                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    <option value="">All letters</option>
                                    {Array.from({ length: 26 }, (_, index) =>
                                        String.fromCharCode(65 + index),
                                    ).map((letter) => (
                                        <option key={letter} value={letter}>
                                            Starts with {letter}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            {(selectedLocationName || unassignedLocationFilter) && (
                                <p className="text-xs text-muted-foreground">
                                {unassignedLocationFilter
                                    ? "Showing departments that do not have a location assigned."
                                    : `Showing departments at ${selectedLocationName} and its sub-locations.`}
                                </p>
                            )}
                        </div>

                {departmentsQuery.isLoading ? (
                    <div role="status" className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
                        <LoaderCircle className="size-4 animate-spin" /> Loading departments...
                    </div>
                ) : departmentsQuery.isError ? (
                    <div role="alert" className="space-y-3 p-5">
                        <p className="text-sm text-destructive">
                            {axios.isAxiosError(departmentsQuery.error)
                                && departmentsQuery.error.response?.status === 403
                                ? "Access denied. Department administration is restricted to Super Admins with the required permission."
                                : departmentErrorMessage(departmentsQuery.error, "Could not load departments.")}
                        </p>
                        <Button variant="outline" onClick={() => void departmentsQuery.refetch()}>
                            Try again
                        </Button>
                    </div>
                ) : departmentsQuery.data?.departments.length ? (
                    <>
                        <Table className="min-w-[1040px]">
                            <TableHeader className="sticky top-0 z-10 bg-muted/50">
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="w-32">Code</TableHead>
                                    <TableHead>Department</TableHead>
                                    <TableHead>Tenant</TableHead>
                                    <TableHead>Location</TableHead>
                                    <TableHead className="w-48">Users</TableHead>
                                    <TableHead className="w-28">Status</TableHead>
                                    <TableHead className="w-16 text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {departmentsQuery.data.departments.map((department) => (
                                    <TableRow key={department.id}>
                                        <TableCell className="font-mono text-xs font-medium">
                                            {department.code || "—"}
                                        </TableCell>
                                        <TableCell className="max-w-[22rem] whitespace-normal">
                                            <p className="font-medium">{department.name}</p>
                                            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                                                {department.description || "No description"}
                                            </p>
                                        </TableCell>
                                        <TableCell className="max-w-[14rem] whitespace-normal">
                                            {department.tenantName || "—"}
                                        </TableCell>
                                        <TableCell className="max-w-[15rem] whitespace-normal">
                                            <span
                                                className="line-clamp-2 text-sm"
                                                title={department.locationPath || department.locationName || ""}
                                            >
                                                {department.locationPath || department.locationName || "Not assigned"}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <div>
                                                <p>
                                                <span className="font-semibold">{department.stats.totalUsers}</span>
                                                <span className="ml-1 text-xs text-muted-foreground">users</span>
                                                </p>
                                                <span className="mt-0.5 block text-xs text-muted-foreground">
                                                    {department.stats.members} students · {department.stats.enrolledCourses} courses
                                                </span>
                                                <DepartmentPermissionGate permission="DEPARTMENT_READ">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        className="mt-2 h-7 px-2"
                                                        aria-label={`Manage users in ${department.name}`}
                                                        onClick={() => setMembersDepartment(department)}
                                                    >
                                                        <Users className="size-3.5" />
                                                        Manage users
                                                    </Button>
                                                </DepartmentPermissionGate>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={department.isActive === false
                                                ? "border-0 bg-muted text-muted-foreground"
                                                : "border-0 bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"}>
                                                {department.isActive === false ? "Inactive" : "Active"}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <DropdownMenu>
                                                <DepartmentPermissionGate permission="DEPARTMENT_READ">
                                                    <DropdownMenuTrigger asChild>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            aria-label={`Actions for ${department.name}`}
                                                        >
                                                            <MoreHorizontal className="size-4" />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                </DepartmentPermissionGate>
                                                <DropdownMenuContent align="end">
                                                    <DepartmentPermissionGate permission="DEPARTMENT_READ">
                                                        <DropdownMenuItem onSelect={() => setHistoryDepartment(department)}>
                                                            <History /> View history
                                                        </DropdownMenuItem>
                                                    </DepartmentPermissionGate>
                                                    <DepartmentPermissionGate permission="DEPARTMENT_UPDATE">
                                                        <DropdownMenuItem onSelect={() => openEditDialog(department)}>
                                                            <Pencil /> Edit department
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem
                                                            disabled={activeMutation.isPending}
                                                            onSelect={() => {
                                                                const action = department.isActive === false ? "activate" : "deactivate";
                                                                if (window.confirm(`Confirm ${action} "${department.name}"?`)) {
                                                                    activeMutation.mutate(department);
                                                                }
                                                            }}
                                                        >
                                                            <Power />
                                                            {department.isActive === false ? "Activate" : "Deactivate"}
                                                        </DropdownMenuItem>
                                                    </DepartmentPermissionGate>
                                                    <DepartmentPermissionGate permission="DEPARTMENT_DELETE">
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            variant="destructive"
                                                            disabled={deleteMutation.isPending}
                                                            onSelect={() => confirmDelete(department)}
                                                        >
                                                            <Trash2 /> Delete department
                                                        </DropdownMenuItem>
                                                    </DepartmentPermissionGate>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        {departmentsQuery.data.totalPages > 1 && (
                            <div className="flex items-center justify-between border-t px-4 py-3">
                                <span className="text-sm text-muted-foreground">
                                    Page {departmentPage + 1} of {departmentsQuery.data.totalPages}
                                </span>
                                <div className="flex gap-2">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={departmentPage === 0}
                                        onClick={() => setDepartmentPage((page) => page - 1)}
                                    >
                                        Previous
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={departmentPage >= departmentsQuery.data.totalPages - 1}
                                        onClick={() => setDepartmentPage((page) => page + 1)}
                                    >
                                        Next
                                    </Button>
                                </div>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="px-6 py-14 text-center">
                        <Building2 className="mx-auto size-10 text-muted-foreground" />
                        <h3 className="mt-3 font-semibold">
                            {departmentSearch.trim() || selectedLocationId !== null || selectedInitial || unassignedLocationFilter
                                ? "No matching departments"
                                : "No departments yet"}
                        </h3>
                        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                            {unassignedLocationFilter
                                ? "All departments currently have a location. Choose another location or view all departments."
                                : selectedLocationName
                                    ? `No departments are assigned to ${selectedLocationName} or its sub-locations. Try “All locations” or “Unassigned location”.`
                                    : departmentSearch.trim() || selectedInitial
                                        ? "Adjust the search or first-letter filter."
                                : "Create a department to organize users, assign a location and manage memberships."}
                        </p>
                        {!departmentSearch.trim() && selectedLocationId === null && !selectedInitial && !unassignedLocationFilter && (
                            <DepartmentPermissionGate permission="DEPARTMENT_CREATE">
                                <Button className="mt-4" onClick={openCreateDialog}>
                                    <Plus className="size-4" /> New Department
                                </Button>
                            </DepartmentPermissionGate>
                        )}
                    </div>
                )}
                    </section>
                </div>
            </section>

            <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
                <DialogContent className="flex max-h-[92vh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl md:left-[calc(50%_+_8rem)] md:w-[calc(100vw_-_20rem)]">
                    <DialogHeader className="sticky top-0 z-10 shrink-0 border-b bg-background p-6 pb-4">
                        <DialogTitle>{editingDepartment ? "Edit Department" : "Create Department"}</DialogTitle>
                        <DialogDescription>
                            Enter a unique name and code, then assign the department to an existing location.
                        </DialogDescription>
                    </DialogHeader>
                    <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitDepartment} noValidate>
                      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6 pt-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <label htmlFor="department-name" className="text-sm font-medium">Name <span className="text-destructive" aria-hidden="true">*</span></label>
                                <Input
                                    id="department-name"
                                    value={name}
                                    onChange={(event) => {
                                        setName(event.target.value);
                                        setErrors((prev) => ({ ...prev, name: undefined }));
                                    }}
                                    maxLength={150}
                                    aria-invalid={!!errors.name}
                                />
                                <p className="text-xs text-muted-foreground">Required · unique · max 150 characters</p>
                                {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
                            </div>
                            <div className="space-y-2">
                                <label htmlFor="department-code" className="text-sm font-medium">Code <span className="text-destructive" aria-hidden="true">*</span></label>
                                <Input
                                    id="department-code"
                                    value={code}
                                    onChange={(event) => {
                                        setCode(event.target.value);
                                        setErrors((prev) => ({ ...prev, code: undefined }));
                                    }}
                                    maxLength={50}
                                    aria-invalid={!!errors.code}
                                />
                                <p className="text-xs text-muted-foreground">Required · unique · max 50 characters</p>
                                {errors.code && <p className="text-xs text-destructive">{errors.code}</p>}
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label htmlFor="department-description" className="text-sm font-medium">Description</label>
                            <Textarea
                                id="department-description"
                                value={description}
                                onChange={(event) => {
                                    setDescription(event.target.value);
                                    setErrors((prev) => ({ ...prev, description: undefined }));
                                }}
                                maxLength={500}
                                rows={4}
                                className="min-h-24 resize-y [field-sizing:fixed] [overflow-wrap:anywhere]"
                                aria-invalid={!!errors.description}
                            />
                            <p className="text-xs text-muted-foreground">Optional · {description.length}/500 characters</p>
                            {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
                        </div>
                        <div className={`grid gap-4 ${tenantOptionsQuery.data && tenantOptionsQuery.data.length > 1 ? "sm:grid-cols-2" : ""}`}>
                            <div className="space-y-2">
                                <label htmlFor="department-location" className="text-sm font-medium">Location</label>
                                <select
                                    id="department-location"
                                    value={locationId}
                                    onChange={(event) => setLocationId(event.target.value)}
                                    disabled={locationTreeQuery.isLoading || locationTreeQuery.isError}
                                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                                >
                                    <option value="">No location assigned</option>
                                    {locationOptions.map((location) => (
                                        <option key={location.id} value={location.id}>
                                            {location.path || location.name}
                                        </option>
                                    ))}
                                </select>
                                {locationTreeQuery.isError && (
                                    <div role="alert" className="space-y-2 text-xs text-destructive">
                                        <p>Location options could not be loaded. Retry before saving this department.</p>
                                        <Button type="button" size="sm" variant="outline" onClick={() => void locationTreeQuery.refetch()}>
                                            Retry locations
                                        </Button>
                                    </div>
                                )}
                            </div>
                            {(tenantOptionsQuery.data?.length ?? 0) > 1 && (
                                <div className="space-y-2">
                                    <label htmlFor="department-tenant" className="text-sm font-medium">Tenant</label>
                                    <select
                                        id="department-tenant"
                                        value={tenantId}
                                        onChange={(event) => setTenantId(event.target.value)}
                                        className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                                    >
                                        <option value="">Select a tenant</option>
                                        {(tenantOptionsQuery.data ?? []).map((tenant) => (
                                            <option key={tenant.id} value={tenant.id}>
                                                {tenant.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            {tenantOptionsQuery.isError && (
                                <div role="alert" className="space-y-2 text-xs text-destructive">
                                    <p>Tenant scope options could not be loaded. Retry before saving this department.</p>
                                    <Button type="button" size="sm" variant="outline" onClick={() => void tenantOptionsQuery.refetch()}>
                                        Retry tenants
                                    </Button>
                                </div>
                            )}
                            {!editingDepartment && !tenantOptionsQuery.isLoading
                                && !tenantOptionsQuery.isError && tenantOptionsQuery.data?.length === 0 && (
                                    <p role="alert" className="text-xs text-destructive">
                                        No active tenant is available. Create or activate a tenant before creating a department.
                                    </p>
                                )}
                        </div>
                      </div>
                        <div className="sticky bottom-0 flex shrink-0 justify-end gap-2 border-t bg-background p-4">
                            <Button type="button" variant="outline" onClick={() => setEditorOpen(false)}>
                                Cancel
                            </Button>
                            <Button
                                type="submit"
                                disabled={saveMutation.isPending
                                    || tenantOptionsQuery.isLoading
                                    || tenantOptionsQuery.isError
                                    || (!editingDepartment && !tenantOptionsQuery.data?.length)
                                    || ((tenantOptionsQuery.data?.length ?? 0) > 1 && !tenantId)
                                    || locationTreeQuery.isLoading
                                    || locationTreeQuery.isError}
                            >
                                {saveMutation.isPending && <LoaderCircle className="size-4 animate-spin" />}
                                {editingDepartment ? "Save changes" : "Create Department"}
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={importDialogOpen}
                onOpenChange={(open) => {
                    setImportDialogOpen(open);
                    if (!open && !importMutation.isPending) setImportFile(null);
                }}
            >
                <DialogContent className="w-[calc(100%-2rem)] sm:max-w-xl md:left-[calc(50%_+_8rem)] md:w-[calc(100vw_-_20rem)]">
                    <DialogHeader>
                        <DialogTitle>Import departments</DialogTitle>
                        <DialogDescription>
                            Upload an Excel or CSV file using the Department template. The import is validated before records are saved.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4">
                        <div className="space-y-2 rounded-lg border border-dashed p-4">
                            <label htmlFor="department-import-file" className="text-sm font-medium">
                                Select file (.xlsx, .xls, .csv)
                            </label>
                            <Input
                                id="department-import-file"
                                type="file"
                                accept=".xlsx,.xls,.csv"
                                onChange={(event) => setImportFile(event.target.files?.[0] ?? null)}
                            />
                            {importFile && (
                                <p className="break-all text-sm text-muted-foreground">
                                    Selected: <span className="font-medium text-foreground">{importFile.name}</span>
                                </p>
                            )}
                        </div>
                        <div className="space-y-2 rounded-lg bg-muted/50 p-4 text-sm">
                            <p className="font-medium">Before importing</p>
                            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                                <li>Name and Code are required and must be unique.</li>
                                <li>Location Code and Tenant Code must match existing records.</li>
                                <li>If any row is invalid or duplicated, the whole file is rejected.</li>
                            </ul>
                            <Button variant="outline" size="sm" onClick={downloadImportTemplate}>
                                <FileSpreadsheet className="size-4" /> Download template
                            </Button>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setImportDialogOpen(false)}
                            disabled={importMutation.isPending}
                        >
                            Cancel
                        </Button>
                        <Button
                            onClick={submitImport}
                            disabled={!importFile || importMutation.isPending}
                        >
                            {importMutation.isPending
                                ? <LoaderCircle className="size-4 animate-spin" />
                                : <Upload className="size-4" />}
                            Validate and import
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {membersDepartment && (
                <DepartmentMembersDialog
                    department={membersDepartment}
                    open={membersDepartment !== null}
                    onOpenChange={(open) => {
                        if (!open) setMembersDepartment(null);
                    }}
                    dialogClassName="md:left-[calc(50%_+_8rem)]"
                />
            )}
            {enrollDepartment && (
                <DepartmentEnrollmentDialog
                    department={enrollDepartment}
                    open={enrollDepartment !== null}
                    onOpenChange={(open) => {
                        if (!open) setEnrollDepartment(null);
                    }}
                />
            )}
            {historyDepartment && (
                <EntityHistoryDialog
                    open={historyDepartment !== null}
                    entityType="DEPARTMENT"
                    entityId={historyDepartment.id ?? null}
                    onClose={() => setHistoryDepartment(null)}
                    contentClassName="md:left-[calc(50%_+_8rem)]"
                />
            )}
        </MainLayout>
    );
}
