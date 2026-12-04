import { departmentApi } from "@/api/features/demo/department.api";
import { PermissionGate } from "@/components/PermissionGate";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePermissions } from "@/hooks/usePermissions";
import type {
    DepartmentUser,
    DepartmentUserPage,
    DepartmentDTO,
} from "@/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Search, UserRound, UserRoundPlus, UserRoundX, Download } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import * as XLSX from "xlsx";

interface DepartmentMembersDialogProps {
    department: DepartmentDTO;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    dialogClassName?: string;
}

const EMPTY_USER_PAGE: DepartmentUserPage = {
    content: [],
    number: 0,
    size: 10,
    totalElements: 0,
    totalPages: 0,
};

export function DepartmentMembersDialog({
    department,
    open,
    onOpenChange,
    dialogClassName,
}: DepartmentMembersDialogProps) {
    const queryClient = useQueryClient();
    const { hasPermission } = usePermissions();
    const canEdit = hasPermission("DEPARTMENT_UPDATE");
    const departmentId = department.id;
    const [search, setSearch] = useState("");
    const [usersPage, setUsersPage] = useState(0);
    const [usersSearch, setUsersSearch] = useState("");
    const [usersRole, setUsersRole] = useState("");
    const [availablePage, setAvailablePage] = useState(0);
    // Các sinh viên đang được tick (giữ nguyên khi chuyển trang)
    const [selectedMembers, setSelectedMembers] = useState<Set<number>>(new Set());
    const [selectedAvailable, setSelectedAvailable] = useState<Set<number>>(new Set());

    useEffect(() => {
        setSearch("");
        setUsersPage(0);
        setUsersSearch("");
        setUsersRole("");
        setAvailablePage(0);
        setSelectedMembers(new Set());
        setSelectedAvailable(new Set());
    }, [departmentId, open]);

    const usersQuery = useQuery({
        queryKey: ["department-users", departmentId, usersPage, usersSearch, usersRole],
        enabled: open && departmentId !== undefined,
        queryFn: () => departmentApi.getUsers(
            departmentId!,
            usersPage,
            usersSearch.trim(),
            usersRole || undefined,
        ),
    });
    const userRolesQuery = useQuery({
        queryKey: ["department-user-roles", departmentId],
        enabled: open && departmentId !== undefined,
        queryFn: () => departmentApi.getUserRoles(departmentId!),
    });
    const availableQuery = useQuery({
        queryKey: ["department-available-users", departmentId, availablePage, search],
        enabled: open && departmentId !== undefined,
        queryFn: () => departmentApi.getAvailableUsers(departmentId!, availablePage, search.trim()),
    });

    const refreshLists = () =>
        Promise.all([
            queryClient.invalidateQueries({ queryKey: ["department-users", departmentId] }),
            queryClient.invalidateQueries({ queryKey: ["department-user-roles", departmentId] }),
            queryClient.invalidateQueries({ queryKey: ["department-members", departmentId] }),
            queryClient.invalidateQueries({ queryKey: ["department-available-users", departmentId] }),
            queryClient.invalidateQueries({ queryKey: ["department-overview"] }),
        ]);

    const membershipMutation = useMutation({
        mutationFn: ({ userId, remove }: { userId: number; remove: boolean }) => {
            if (!departmentId) {
                throw new Error("Cannot update membership because the department ID is missing.");
            }
            return remove
                ? departmentApi.removeUser(departmentId, userId)
                : departmentApi.assignUser(departmentId, userId);
        },
        onSuccess: async (_, variables) => {
            toast.success(
                variables.remove
                    ? "User removed from the department."
                    : "User added to the department.",
            );
            // Bỏ tick của người vừa được xử lý riêng lẻ
            const unselect = (prev: Set<number>) => {
                const next = new Set(prev);
                next.delete(variables.userId);
                return next;
            };
            if (variables.remove) setSelectedMembers(unselect);
            else setSelectedAvailable(unselect);
            await refreshLists();
        },
        onError: (error) => {
            toast.error(error instanceof Error ? error.message : "Could not update department membership.");
        },
    });

    const bulkMutation = useMutation({
        mutationFn: ({ ids, remove }: { ids: number[]; remove: boolean }) => {
            if (!departmentId) {
                throw new Error("Cannot update membership because the department ID is missing.");
            }
            return remove
                ? departmentApi.removeUsers(departmentId, ids)
                : departmentApi.assignUsers(departmentId, ids);
        },
        onSuccess: async (result, variables) => {
            const total = result.succeeded.length + result.failed.length;
            const action = variables.remove ? "removed from" : "added to";
            if (result.failed.length === 0) {
                toast.success(`${result.succeeded.length} user(s) ${action} the department.`);
            } else {
                toast.warning(
                    `${result.succeeded.length} of ${total} user(s) ${action} the department; ${result.failed.length} failed.`,
                );
            }
            // Chỉ giữ lại tick của những người bị lỗi để có thể thử lại
            const remaining = new Set(result.failed);
            if (variables.remove) setSelectedMembers(remaining);
            else setSelectedAvailable(remaining);
            await refreshLists();
        },
        onError: (error) => {
            toast.error(error instanceof Error ? error.message : "Could not update department membership.");
        },
    });

    const busy = membershipMutation.isPending || bulkMutation.isPending;

    const runBulk = (selected: Set<number>, remove: boolean) => {
        if (selected.size === 0 || busy) return;
        const action = remove ? "remove" : "add";
        if (!window.confirm(`Confirm ${action} ${selected.size} user(s) ${remove ? "from" : "to"} this department?`)) {
            return;
        }
        bulkMutation.mutate({ ids: Array.from(selected), remove });
    };

    const exportUsers = async () => {
        if (departmentId === undefined) {
            toast.error("Cannot export users because the department ID is missing.");
            return;
        }
        try {
            const users = await departmentApi.getAllUsers(
                departmentId,
                usersSearch.trim(),
                usersRole || undefined,
            );
            const rows = users.map((user) => ({
                Role: user.roles.join(", "),
                "Full Name": user.fullName,
                Email: user.email,
                Status: user.status,
                "Student Code": user.studentCode ?? "",
            }));
            const sheet = XLSX.utils.json_to_sheet(rows);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, sheet, "Department Users");
            XLSX.writeFile(workbook, `${department.code}-users.xlsx`);
            toast.success(`Exported ${users.length} user(s).`);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not export department users.");
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent
                className={`flex max-h-[92vh] w-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-5xl md:w-[calc(100vw_-_20rem)] ${dialogClassName ?? ""}`}
            >
                <DialogHeader className="shrink-0 border-b px-6 py-4">
                    <DialogTitle>Department users — {department.name}</DialogTitle>
                    <DialogDescription>
                        Search and filter department users, inspect account details, and manage membership.
                    </DialogDescription>
                </DialogHeader>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-6">
                    <DepartmentUserDirectory
                        department={department}
                        page={usersQuery.data ?? EMPTY_USER_PAGE}
                        roles={userRolesQuery.data ?? []}
                        isLoading={usersQuery.isLoading}
                        isError={usersQuery.isError}
                        error={usersQuery.error}
                        onRetry={() => void usersQuery.refetch()}
                        onSearch={(value) => {
                            setUsersSearch(value);
                            setUsersPage(0);
                            setSelectedMembers(new Set());
                        }}
                        onRoleChange={(value) => {
                            setUsersRole(value);
                            setUsersPage(0);
                            setSelectedMembers(new Set());
                        }}
                        search={usersSearch}
                        role={usersRole}
                        selected={selectedMembers}
                        onSelectedChange={setSelectedMembers}
                        currentPage={usersPage}
                        onPageChange={setUsersPage}
                        busy={busy}
                        canEdit={canEdit}
                        onBulkRemove={() => runBulk(selectedMembers, true)}
                        onRemove={(user) => {
                            if (window.confirm(`Remove ${user.fullName} from ${department.name}?`)) {
                                membershipMutation.mutate({ userId: user.id, remove: true });
                            }
                        }}
                        onExport={exportUsers}
                    />

                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            aria-label="Search other users"
                            className="pl-9"
                            placeholder="Search by name, email or user code"
                            value={search}
                            onChange={(event) => {
                                setSearch(event.target.value);
                                setAvailablePage(0);
                                setSelectedAvailable(new Set());
                            }}
                        />
                    </div>

                    <section className="space-y-3 border-t pt-5">
                        <div className="flex items-center justify-between">
                            <h3 className="font-semibold">Other users</h3>
                            <span className="text-sm text-muted-foreground">
                                {availableQuery.data?.totalElements ?? 0}
                            </span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            Active users in this tenant can belong to multiple departments.
                        </p>
                        <AvailableUserList
                            page={availableQuery.data ?? EMPTY_USER_PAGE}
                            isLoading={availableQuery.isLoading}
                            isError={availableQuery.isError}
                            error={availableQuery.error}
                            onRetry={() => void availableQuery.refetch()}
                            emptyMessage="No other active users match this search."
                            onPageChange={setAvailablePage}
                            selection={canEdit ? {
                                selected: selectedAvailable,
                                onChange: setSelectedAvailable,
                                disabled: busy,
                                actions: (
                                    <Button
                                        size="sm"
                                        disabled={busy}
                                        onClick={() => runBulk(selectedAvailable, false)}
                                    >
                                        {bulkMutation.isPending && !bulkMutation.variables?.remove
                                            ? <LoaderCircle className="size-4 animate-spin" />
                                            : <UserRoundPlus className="size-4" />}
                                        Add selected ({selectedAvailable.size})
                                    </Button>
                                ),
                            } : undefined}
                        >
                            {(user) => (
                                <PermissionGate permission="DEPARTMENT_UPDATE">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={busy}
                                        onClick={() => {
                                            if (window.confirm(`Add ${user.fullName} to ${department.name}?`)) {
                                                membershipMutation.mutate({ userId: user.id, remove: false });
                                            }
                                        }}
                                    >
                                        <UserRoundPlus className="size-4" />
                                        Add
                                    </Button>
                                </PermissionGate>
                            )}
                        </AvailableUserList>
                    </section>
                </div>
            </DialogContent>
        </Dialog>
    );
}

interface UserSelection {
    selected: Set<number>;
    onChange: (next: Set<number>) => void;
    disabled?: boolean;
    /** Nút hành động hàng loạt, chỉ hiện khi đã tick ít nhất 1 sinh viên. */
    actions: ReactNode;
}

interface DepartmentUserDirectoryProps {
    department: DepartmentDTO;
    page: DepartmentUserPage;
    roles: string[];
    isLoading: boolean;
    isError: boolean;
    error: Error | null;
    onRetry: () => void;
    search: string;
    role: string;
    onSearch: (value: string) => void;
    onRoleChange: (value: string) => void;
    selected: Set<number>;
    onSelectedChange: (next: Set<number>) => void;
    currentPage: number;
    onPageChange: (page: number) => void;
    busy: boolean;
    canEdit: boolean;
    onBulkRemove: () => void;
    onRemove: (user: DepartmentUser) => void;
    onExport: () => void;
}

function DepartmentUserDirectory({
    department,
    page,
    roles,
    isLoading,
    isError,
    error,
    onRetry,
    search,
    role,
    onSearch,
    onRoleChange,
    selected,
    onSelectedChange,
    currentPage,
    onPageChange,
    busy,
    canEdit,
    onBulkRemove,
    onRemove,
    onExport,
}: DepartmentUserDirectoryProps) {
    const allOnPageSelected = page.content.length > 0
        && page.content.every((user) => selected.has(user.id));

    const togglePage = (checked: boolean) => {
        const next = new Set(selected);
        page.content.forEach((user) => {
            if (checked) next.add(user.id);
            else next.delete(user.id);
        });
        onSelectedChange(next);
    };

    const toggleUser = (userId: number, checked: boolean) => {
        const next = new Set(selected);
        if (checked) next.add(userId);
        else next.delete(userId);
        onSelectedChange(next);
    };

    return (
        <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 className="font-semibold">Users in department</h3>
                    <p className="text-xs text-muted-foreground">{page.totalElements} user(s)</p>
                </div>
                <Button variant="outline" size="sm" onClick={onExport}>
                    <Download className="size-4" /> Export Excel
                </Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                        aria-label="Search department users"
                        className="pl-9"
                        placeholder="Search by name, email or user code"
                        value={search}
                        onChange={(event) => onSearch(event.target.value)}
                    />
                </div>
                <select
                    aria-label="Filter users by role"
                    className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                    value={role}
                    onChange={(event) => onRoleChange(event.target.value)}
                >
                    <option value="">All roles</option>
                    {roles.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
            </div>

            {isLoading ? (
                <div role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                    <LoaderCircle className="size-4 animate-spin" /> Loading users...
                </div>
            ) : isError ? (
                <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 p-4">
                    <p className="text-sm text-destructive">
                        {error instanceof Error ? error.message : "Could not load department users."}
                    </p>
                    <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>
                </div>
            ) : page.content.length === 0 ? (
                <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">
                    No users match the selected search and role.
                </p>
            ) : (
                <>
                    {canEdit && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex items-center gap-2 text-sm">
                                <Checkbox
                                    checked={allOnPageSelected}
                                    disabled={busy}
                                    onCheckedChange={(checked) => togglePage(checked === true)}
                                    aria-label="Select users on this page"
                                />
                                Select this page
                            </label>
                            {selected.size > 0 && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={busy}
                                    onClick={onBulkRemove}
                                >
                                    {busy ? <LoaderCircle className="size-4 animate-spin" /> : <UserRoundX className="size-4" />}
                                    Remove selected ({selected.size})
                                </Button>
                            )}
                        </div>
                    )}
                    <div className="overflow-x-auto rounded-lg border">
                        <table className="w-full min-w-[980px] text-sm">
                            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
                                <tr>
                                    {canEdit && <th className="w-10 px-3 py-2" />}
                                    <th className="w-36 px-3 py-2">Role</th>
                                    <th className="w-48 px-3 py-2">Full Name</th>
                                    <th className="w-[28rem] px-3 py-2">Email</th>
                                    <th className="w-28 px-3 py-2">Status</th>
                                    <th className="w-36 px-3 py-2">Student Code</th>
                                    {canEdit && <th className="w-32 px-3 py-2">Actions</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {page.content.map((user) => (
                                    <tr key={user.id}>
                                        {canEdit && (
                                            <td className="px-3 py-2">
                                                <Checkbox
                                                    checked={selected.has(user.id)}
                                                    disabled={busy}
                                                    onCheckedChange={(checked) => toggleUser(user.id, checked === true)}
                                                    aria-label={`Select ${user.fullName}`}
                                                />
                                            </td>
                                        )}
                                        <td className="whitespace-normal px-3 py-2">{user.roles.join(", ") || "—"}</td>
                                        <td className="whitespace-normal px-3 py-2 font-medium">{user.fullName}</td>
                                        <td className="max-w-[28rem] whitespace-normal break-all px-3 py-2">{user.email}</td>
                                        <td className="px-3 py-2">
                                            <span className="rounded-full bg-slate-900 px-2 py-1 text-xs text-white dark:bg-slate-100 dark:text-slate-900">
                                                {user.status}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2">{user.studentCode || "—"}</td>
                                        {canEdit && (
                                            <td className="px-3 py-2">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    disabled={busy}
                                                    onClick={() => onRemove(user)}
                                                >
                                                    <UserRoundX className="size-4" /> Remove
                                                </Button>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {page.totalPages > 1 && (
                        <div className="flex items-center justify-between text-sm">
                            <span className="text-muted-foreground">
                                Page {currentPage + 1} of {page.totalPages}
                            </span>
                            <div className="flex gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={currentPage === 0}
                                    onClick={() => onPageChange(currentPage - 1)}
                                >
                                    Previous
                                </Button>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={currentPage >= page.totalPages - 1}
                                    onClick={() => onPageChange(currentPage + 1)}
                                >
                                    Next
                                </Button>
                            </div>
                        </div>
                    )}
                </>
            )}
            <p className="sr-only" aria-live="polite">
                Department: {department.name}
            </p>
        </section>
    );
}

function AvailableUserList({
    page,
    isLoading,
    isError,
    error,
    onRetry,
    emptyMessage,
    onPageChange,
    selection,
    children,
}: {
    page: DepartmentUserPage;
    isLoading: boolean;
    isError: boolean;
    error: Error | null;
    onRetry: () => void;
    emptyMessage: string;
    onPageChange: (page: number) => void;
    selection?: UserSelection;
    children: (user: DepartmentUser) => ReactNode;
}) {
    if (isLoading) {
        return (
            <div role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" /> Loading users...
            </div>
        );
    }

    if (isError) {
        return (
            <div role="alert" className="space-y-3 rounded-lg border border-destructive/30 p-4">
                <p className="text-sm text-destructive">
                    {error instanceof Error ? error.message : "Could not load users."}
                </p>
                <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>
            </div>
        );
    }

    if (page.content.length === 0) {
        return <p className="rounded-lg border border-dashed p-5 text-center text-sm text-muted-foreground">{emptyMessage}</p>;
    }

    const selectedCount = selection?.selected.size ?? 0;
    const allOnPageSelected =
        !!selection && page.content.every((user) => selection.selected.has(user.id));

    const toggleOne = (userId: number, checked: boolean) => {
        if (!selection) return;
        const next = new Set(selection.selected);
        if (checked) next.add(userId);
        else next.delete(userId);
        selection.onChange(next);
    };

    const togglePage = (checked: boolean) => {
        if (!selection) return;
        const next = new Set(selection.selected);
        page.content.forEach((user) => {
            if (checked) next.add(user.id);
            else next.delete(user.id);
        });
        selection.onChange(next);
    };

    return (
        <>
            {selection && (
                <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                        <Checkbox
                            checked={allOnPageSelected}
                            disabled={selection.disabled}
                            onCheckedChange={(checked) => togglePage(checked === true)}
                            aria-label="Select all users on this page"
                        />
                        Select all users on this page
                    </label>
                    {selectedCount > 0 && (
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{selectedCount} selected</span>
                            <Button
                                variant="ghost"
                                size="sm"
                                disabled={selection.disabled}
                                onClick={() => selection.onChange(new Set())}
                            >
                                Clear
                            </Button>
                            {selection.actions}
                        </div>
                    )}
                </div>
            )}
            <div className="max-h-56 divide-y overflow-y-auto rounded-lg border">
                {page.content.map((user) => {
                    const checked = selection?.selected.has(user.id) ?? false;
                    return (
                        <div
                            key={user.id}
                            className={`flex items-center justify-between gap-3 p-3 ${checked ? "bg-muted/50" : ""}`}
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                {selection && (
                                    <Checkbox
                                        checked={checked}
                                        disabled={selection.disabled}
                                        onCheckedChange={(value) => toggleOne(user.id, value === true)}
                                        aria-label={`Select ${user.fullName}`}
                                    />
                                )}
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
                                    <UserRound className="size-4 text-muted-foreground" />
                                </span>
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium">{user.fullName}</p>
                                    <p className="truncate text-xs text-muted-foreground">
                                        {user.roles.join(", ") || "No role"} · {user.email}
                                        {user.studentCode ? ` · ${user.studentCode}` : ""}
                                    </p>
                                </div>
                            </div>
                            {children(user)}
                        </div>
                    );
                })}
            </div>
            {page.totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                        Page {page.number + 1} of {page.totalPages}
                    </span>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={page.number === 0}
                            onClick={() => onPageChange(page.number - 1)}
                        >
                            Previous
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={page.number >= page.totalPages - 1}
                            onClick={() => onPageChange(page.number + 1)}
                        >
                            Next
                        </Button>
                    </div>
                </div>
            )}
        </>
    );
}
