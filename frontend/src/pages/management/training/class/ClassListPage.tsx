import {
    ArrowDown,
    ArrowUp,
    CalendarDays,
    ChevronsUpDown,
    Download,
    Eye,
    GraduationCap,
    HelpCircle,
    ListChecks,
    MoreHorizontal,
    Pencil,
    Plus,
    RefreshCw,
    Search,
    SlidersHorizontal,
    Trash2,
    Upload,
    X,
    AlertTriangle,
    Copy,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClassKpiCards } from "./components/ClassKpiCards";
import { matchesClassKpi, useClassStatistics } from "@/hooks/useClassInsights";
import { Link } from "react-router-dom";
import * as XLSX from "xlsx";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { NativeSelect } from "@/components/common/NativeSelect";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useClasses } from "@/hooks/useClasses";
import { usePermissions } from "@/hooks/usePermissions";
import { clsApi } from "@/api/features/cls.api";
import { cn } from "@/lib/utils";
import type { ExternalClass } from "@/types";
import {
    classTitle,
    countActiveFilters,
    filterClasses,
    getClassStatusMeta,
    paginate,
    sortClasses,
    type ClassSortKey,
} from "@/utils/class.utils";
import { formatDate } from "@/utils/session.utils";
import { ClassStatusBadge } from "./components/ClassStatusBadge";
import { ClassModal } from "./components/ClassModal";
import { ClassImportModal } from "./components/ClassImportModal";
import { ClassHistory } from "./components/ClassHistory";
import { classErrorMessage } from "./class-error";
import { classProgramLabel, classStatusLabel, trainingValue } from "./components/class-display";
import { PAGE_SIZES, useClassListState, type ClassListState } from "./useClassListState";

const UNAVAILABLE_TITLE = "Chưa có thông tin";

function Unavailable() {
    return (
        <span className="text-muted-foreground" title={UNAVAILABLE_TITLE}>
            —
        </span>
    );
}

function SortHead({
    label,
    sortKey,
    state,
    onSort,
}: {
    label: string;
    sortKey: ClassSortKey;
    state: Pick<ClassListState, "sortKey" | "sortDirection">;
    onSort: (key: ClassSortKey) => void;
}) {
    const active = state.sortKey === sortKey;
    const Icon = !active ? ChevronsUpDown : state.sortDirection === "asc" ? ArrowUp : ArrowDown;

    return (
        <TableHead aria-sort={active ? (state.sortDirection === "asc" ? "ascending" : "descending") : "none"}>
            <button
                type="button"
                onClick={() => onSort(sortKey)}
                className="inline-flex items-center gap-1.5 rounded-sm py-2 hover:text-blue-800 focus-visible:outline-2 dark:hover:text-blue-300"
            >
                {label}
                <Icon className={cn("size-3.5", !active && "text-muted-foreground")} aria-hidden />
            </button>
        </TableHead>
    );
}

function RowActions({
    item,
    listSearch,
    onEdit,
    onDelete,
    onDuplicate,
    canDuplicate,
    onRestore,
    onHistory,
    canRestore,
}: {
    item: ExternalClass;
    listSearch: string;
    onEdit: (item: ExternalClass) => void;
    onDelete: (item: ExternalClass) => void;
    onDuplicate: (item: ExternalClass) => void;
    canDuplicate: boolean;
    onRestore: (item: ExternalClass) => void;
    onHistory: (item: ExternalClass) => void;
    canRestore: boolean;
}) {
    return (
        <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Thao tác lớp ${classTitle(item)}`}>
                    <MoreHorizontal />
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
                {item.isActive !== false && <>
                <DropdownMenuItem asChild>
                    <Link to={`/classes/${item.id}`} state={{ listSearch }}>
                        <Eye className="size-4 mr-2" /> Xem chi tiết
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link to={`/classes/${item.id}?tab=calendar`} state={{ listSearch }}>
                        <CalendarDays className="size-4 mr-2" /> Xem lịch đào tạo
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                    <Link to={`/sessions?classId=${item.id}`}>
                        <ListChecks className="size-4 mr-2" /> Xem buổi học
                    </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {canDuplicate && <DropdownMenuItem onClick={() => onDuplicate(item)} className="cursor-pointer">
                    <Copy className="size-4 mr-2" /> Nhân bản lớp học
                </DropdownMenuItem>}
                <DropdownMenuItem onClick={() => onEdit(item)} className="cursor-pointer">
                    <Pencil className="size-4 mr-2 text-blue-600" /> Chỉnh sửa lớp
                </DropdownMenuItem>
                <DropdownMenuItem
                    onClick={() => onDelete(item)}
                    className="cursor-pointer text-red-600 focus:text-red-600 dark:text-red-400"
                >
                    <Trash2 className="size-4 mr-2" /> Ngừng sử dụng lớp
                </DropdownMenuItem>
                </>}
                {item.isActive === false && <>
                    <DropdownMenuItem onClick={() => onHistory(item)}>Xem lịch sử lớp</DropdownMenuItem>
                    {canRestore && <DropdownMenuItem onClick={() => onRestore(item)}><RefreshCw className="size-4 mr-2" />Khôi phục lớp</DropdownMenuItem>}
                </>}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function ClassTableSkeleton() {
    return (
        <div role="status" aria-busy="true" aria-label="Đang tải danh sách lớp" className="divide-y">
            {Array.from({ length: 8 }, (_, row) => (
                <div key={row} className="flex items-center gap-6 px-4 py-4">
                    <Skeleton className="h-5 w-8" />
                    <Skeleton className="h-5 w-40" />
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-5 w-28" />
                    <Skeleton className="ml-auto h-6 w-28 rounded-full" />
                </div>
            ))}
        </div>
    );
}

function EmptyState({ filtered, archived, onClear, onCreate }: { filtered: boolean; archived?: boolean; onClear: () => void; onCreate: () => void }) {
    return (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center text-muted-foreground">
            <GraduationCap className="size-8" aria-hidden />
            <p className="text-sm">
                {archived ? "Không có lớp đã ngừng sử dụng phù hợp." : filtered ? "Không có lớp phù hợp với bộ lọc." : "Chưa có lớp học."}
            </p>
            {filtered || archived ? (
                <Button variant="outline" size="sm" onClick={onClear} aria-label="Xóa tìm kiếm và bộ lọc">
                    Xóa tìm kiếm và bộ lọc
                </Button>
            ) : (
                <Button size="sm" onClick={onCreate} className="bg-blue-800 hover:bg-blue-900 text-white gap-1.5">
                    <Plus className="size-4" /> Tạo lớp học đầu tiên
                </Button>
            )}
        </div>
    );
}

export default function ClassListPage() {
    const list = useClassListState();
    const { state } = list;
    const classes = useClasses(state.archived ? { params: { status: "all", size: 100, active: false } } : undefined);
    const statistics = useClassStatistics();
    const queryClient = useQueryClient();
    const { hasPermission } = usePermissions();
    const readinessAlerts = useQuery({
        queryKey: ["classes", "readiness-alerts"], queryFn: clsApi.getReadinessAlerts,
        enabled: state.urgent && !state.archived && hasPermission("CLASS_READ"), staleTime: 60_000, retry: false,
    });
    const urgentClasses = useMemo(() => new Map((readinessAlerts.data ?? []).map(alert => [alert.classId, alert])), [readinessAlerts.data]);
    const { filters, sortKey, sortDirection, page, pageSize } = state;
    const data = classes.data;

    // Modals state
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [importModalOpen, setImportModalOpen] = useState(false);
    const [editingClass, setEditingClass] = useState<ExternalClass | null>(null);
    const [cloneSource, setCloneSource] = useState<ExternalClass | null>(null);
    const [restoringClass, setRestoringClass] = useState<ExternalClass | null>(null);
    const [historyClass, setHistoryClass] = useState<ExternalClass | null>(null);
    const restore = useMutation({ mutationFn: clsApi.restore, onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: ["classes"] }); setRestoringClass(null);
    } });

    const handleOpenCreate = () => {
        setCloneSource(null);
        setCreateModalOpen(true);
    };
    const handleDuplicate = (item: ExternalClass) => {
        setCloneSource(item);
        setCreateModalOpen(true);
    };

    // Delete confirmation state
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    const [deletingClass, setDeletingClass] = useState<ExternalClass | null>(null);
    const [deleteError, setDeleteError] = useState("");
    const [isDeleting, setIsDeleting] = useState(false);

    // Selected rows state
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

    const statusChoices = useMemo(
        () => [...new Set((data ?? []).map((item) => getClassStatusMeta(item.status).label))].sort(),
        [data],
    );
    const programChoices = useMemo(
        () => [...new Map((data ?? []).flatMap(item => {
            const value = item.programId != null ? String(item.programId) : item.program;
            return value ? [[value, { value, label: item.programId != null ? classProgramLabel(item.programId) : value }] as const] : [];
        })).values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true })),
        [data],
    );
    const visible = useMemo(
        () => sortClasses(filterClasses(data ?? [], filters).filter(item => matchesClassKpi(item, state.kpi, statistics.data)
            && (!state.urgent || urgentClasses.has(item.id))), sortKey, sortDirection),
        [data, filters, sortKey, sortDirection, state.kpi, state.urgent, statistics.data, urgentClasses],
    );

    const slice = paginate(visible, page, pageSize);
    const activeFilterCount = countActiveFilters(filters);
    const hasCriteria = activeFilterCount > 0 || filters.search.trim() !== "" || state.kpi !== "all" || state.urgent;

    const countText = classes.isPending
        ? "Đang tải…"
        : classes.isError
          ? "Không thể tải"
          : `${visible.length} lớp${
                data && visible.length !== data.length ? ` trên ${data.length}` : ""
            }`;

    // Export to Excel function
    const handleExportExcel = () => {
        const exportData = visible.map((item, index) => ({
            "STT": index + 1,
            "Mã lớp (Class Code)": item.code || "",
            "Tên lớp (Class Name)": item.name || item.code || "",
            "Khu vực (Site)": item.site || "",
            "Đối tượng (Trainee Type)": item.traineeType || "",
            "Chương trình đào tạo (Program)": item.program || classProgramLabel(item.programId),
            "Quản lý lớp (Class Admin)": item.classAdmin || "—",
            "Sĩ số học viên (Trainees)": item.enrolledTrainees != null ? `${item.enrolledTrainees} / ${item.plannedSize ?? "—"}` : `— / ${item.plannedSize ?? "—"}`,
            "Ngày bắt đầu (Start Date)": item.startDate ? formatDate(item.startDate) : "—",
            "Ngày kết thúc (End Date)": item.endDate ? formatDate(item.endDate) : "—",
            "Giảng viên chính (Master Trainer)": item.masterTrainer || "—",
            "Trạng thái (Status)": classStatusLabel(getClassStatusMeta(item.status).label),
        }));

        const ws = XLSX.utils.json_to_sheet(exportData, { header: [
            "STT", "Mã lớp (Class Code)", "Tên lớp (Class Name)", "Khu vực (Site)",
            "Đối tượng (Trainee Type)", "Chương trình đào tạo (Program)", "Quản lý lớp (Class Admin)",
            "Sĩ số học viên (Trainees)", "Ngày bắt đầu (Start Date)", "Ngày kết thúc (End Date)",
            "Giảng viên chính (Master Trainer)", "Trạng thái (Status)",
        ] });
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Danh sách lớp học");
        const today = new Date().toISOString().split("T")[0];
        XLSX.writeFile(wb, `FAMS_Danh_Sach_Lop_Hoc_${today}.xlsx`);
    };

    // Edit handler
    const handleOpenEdit = (item: ExternalClass) => {
        setEditingClass(item);
        setEditModalOpen(true);
    };

    // Delete handler
    const handleOpenDelete = (item: ExternalClass) => {
        setDeletingClass(item);
        setDeleteError("");
        setDeleteModalOpen(true);
    };

    const handleConfirmDelete = async () => {
        if (!deletingClass) return;

        // Business Rule 5: Cannot delete active, completed or class with enrolled students
        if (deletingClass.enrolledTrainees && deletingClass.enrolledTrainees > 0) {
            setDeleteError(`Quy tắc xóa: Không thể xóa lớp '${deletingClass.code}' vì đã có ${deletingClass.enrolledTrainees} học viên.`);
            return;
        }
        if (deletingClass.status === "active" || deletingClass.status === "completed") {
            setDeleteError(`Quy tắc xóa: Không thể xóa lớp học đang ở trạng thái '${classStatusLabel(getClassStatusMeta(deletingClass.status).label)}'.`);
            return;
        }

        setIsDeleting(true);
        try {
            await clsApi.deleteClass(deletingClass.id);
            await queryClient.invalidateQueries({ queryKey: ["classes"] });
            setDeleteModalOpen(false);
        } catch (error) {
            setDeleteError(classErrorMessage(error, "Không thể ngừng sử dụng lớp. Vui lòng thử lại."));
        } finally {
            setIsDeleting(false);
        }
    };

    // Toggle select all
    const handleToggleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedIds(new Set(slice.items.map(item => item.id)));
        } else {
            setSelectedIds(new Set());
        }
    };

    // Toggle single row select
    const handleToggleSelect = (id: number, checked: boolean) => {
        const next = new Set(selectedIds);
        if (checked) {
            next.add(id);
        } else {
            next.delete(id);
        }
        setSelectedIds(next);
    };

    return (
        <MainLayout pathName={{ classes: "Danh sách lớp học" }}>
            <section className="w-full min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground shadow-sm">
                <ClassKpiCards active={state.kpi} onSelect={list.setKpi} query={statistics} />
                <header className="flex flex-col gap-4 border-b p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h1 className="text-lg font-semibold">Danh sách lớp học</h1>
                            <span title="Quản lý danh sách lớp học đào tạo FAMS">
                                <HelpCircle className="size-4 text-muted-foreground" aria-hidden />
                            </span>
                        </div>
                        <p className="text-sm text-muted-foreground" aria-live="polite">
                            {countText}
                        </p>
                    </div>

                    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                        <Button variant={state.urgent ? "default" : "outline"} aria-pressed={state.urgent}
                            disabled={state.archived || !hasPermission("CLASS_READ")} onClick={() => list.setUrgent(!state.urgent)}>
                            <AlertTriangle className="size-4" /> Cần xử lý gấp
                        </Button>
                        <NativeSelect aria-label="Phạm vi lớp" className="w-auto" value={state.archived ? "inactive" : "active"}
                            onChange={event => list.setArchived(event.target.value === "inactive")}>
                            <option value="active">Lớp đang sử dụng</option>
                            <option value="inactive">Lớp đã ngừng sử dụng</option>
                        </NativeSelect>
                        {/* Search Input */}
                        <div className="relative min-w-[12rem] flex-1 sm:w-60 sm:flex-none">
                            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
                            <Input
                                aria-label="Tìm lớp học"
                                placeholder="Tìm theo mã hoặc tên lớp..."
                                value={filters.search}
                                onChange={(event) => list.setSearch(event.target.value)}
                                className="px-9"
                            />
                            {filters.search && (
                                <button
                                    type="button"
                                    aria-label="Xóa tìm kiếm"
                                    onClick={() => list.setSearch("")}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:text-foreground"
                                >
                                    <X className="size-3.5" />
                                </button>
                            )}
                        </div>

                        {/* Filter Popover */}
                        <Popover>
                            <PopoverTrigger asChild>
                                <Button variant="outline">
                                    <SlidersHorizontal /> Bộ lọc
                                    {activeFilterCount > 0 && <Badge className="bg-blue-800 text-white">{activeFilterCount}</Badge>}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent align="end" className="w-80 space-y-4">
                                <div className="grid gap-1.5">
                                    <Label htmlFor="class-filter-status">Trạng thái</Label>
                                    <NativeSelect
                                        id="class-filter-status"
                                        value={filters.status}
                                        onChange={(event) => list.setFilters({ status: event.target.value })}
                                    >
                                        <option value="">Tất cả trạng thái</option>
                                        {statusChoices.map((choice) => (
                                            <option key={choice} value={choice}>
                                                {classStatusLabel(choice)}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </div>
                                <div className="grid gap-1.5">
                                    <Label htmlFor="class-filter-program">Chương trình đào tạo</Label>
                                    <NativeSelect
                                        id="class-filter-program"
                                        value={filters.programId}
                                        onChange={(event) => list.setFilters({ programId: event.target.value })}
                                    >
                                        <option value="">Tất cả chương trình</option>
                                        {programChoices.map(({ value, label }) => (
                                            <option key={value} value={value}>
                                                {label}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="class-filter-from">Ngày bắt đầu từ</Label>
                                        <Input
                                            id="class-filter-from"
                                            type="date"
                                            value={filters.startFrom}
                                            onChange={(event) => list.setFilters({ startFrom: event.target.value })}
                                        />
                                    </div>
                                    <div className="grid gap-1.5">
                                        <Label htmlFor="class-filter-to">Ngày bắt đầu đến</Label>
                                        <Input
                                            id="class-filter-to"
                                            type="date"
                                            value={filters.startTo}
                                            onChange={(event) => list.setFilters({ startTo: event.target.value })}
                                        />
                                    </div>
                                </div>
                                <Button variant="ghost" size="sm" className="w-full" disabled={!hasCriteria} onClick={list.clearFilters}>
                                    Xóa tìm kiếm và bộ lọc
                                </Button>
                            </PopoverContent>
                        </Popover>

                        {/* Reload Button */}
                        <Button
                            variant="outline"
                            size="icon"
                            aria-label="Làm mới danh sách lớp"
                            title="Tải lại danh sách lớp học"
                            disabled={classes.isFetching}
                            onClick={() => void classes.refetch()}
                        >
                            <RefreshCw className={cn(classes.isFetching && "animate-spin")} />
                        </Button>

                        {/* Export Button */}
                        <Button
                            variant="outline"
                            onClick={handleExportExcel}
                            title="Xuất danh sách lớp ra file Excel"
                            className="gap-1.5"
                        >
                            <Download className="size-4 text-emerald-600" /> Xuất Excel
                        </Button>

                        {/* Import Button */}
                        <Button
                            variant="outline"
                            onClick={() => setImportModalOpen(true)}
                            title="Nhập danh sách lớp từ file Excel"
                            className="gap-1.5"
                        >
                            <Upload className="size-4 text-blue-600" /> Nhập Excel
                        </Button>

                        {/* Create Class Button */}
                        <Button
                            onClick={handleOpenCreate}
                            className="bg-blue-800 hover:bg-blue-900 text-white gap-1.5"
                        >
                            <Plus className="size-4" /> Tạo lớp học
                        </Button>
                    </div>
                </header>

                {state.urgent && readinessAlerts.isError ? <div role="alert" className="p-4 text-sm text-destructive">
                    Không thể kiểm tra các lớp cần xử lý gấp.
                    <Button variant="link" onClick={() => void readinessAlerts.refetch()}>Thử lại</Button>
                </div> : classes.isError ? (
                    <ApiErrorState locale="vi" error={classes.error} resource="danh sách lớp học" onRetry={() => void classes.refetch()} />
                ) : classes.isPending || (state.urgent && readinessAlerts.isPending) ? (
                    <ClassTableSkeleton />
                ) : state.kpi === "upcoming" && !statistics.data ? (
                    <div role="status" className="p-6 text-sm text-muted-foreground">Cần tải thống kê để xác định các lớp sắp khai giảng.
                        <Button variant="link" onClick={() => list.setKpi("all")}>Bỏ lọc theo thống kê</Button></div>
                ) : !data || data.length === 0 ? (
                    <EmptyState filtered={false} archived={state.archived} onClear={list.clearFilters} onCreate={handleOpenCreate} />
                ) : visible.length === 0 ? (
                    <EmptyState filtered archived={state.archived} onClear={list.clearFilters} onCreate={handleOpenCreate} />
                ) : (
                    <>
                        <Table
                            aria-label="Danh sách lớp học"
                            className="min-w-[1100px] [&_td]:px-4 [&_td]:py-3 [&_th]:px-4"
                            containerClassName="fams-scrollbar max-h-[min(55dvh,30rem)] overflow-y-auto"
                        >
                            <TableHeader className="bg-muted/50">
                                <TableRow>
                                    <TableHead className="w-10">
                                        <Checkbox
                                            checked={slice.items.length > 0 && slice.items.every(item => selectedIds.has(item.id))}
                                            onCheckedChange={(checked) => handleToggleSelectAll(Boolean(checked))}
                                            aria-label="Chọn tất cả lớp trên trang"
                                        />
                                    </TableHead>
                                    <TableHead className="w-12">#</TableHead>
                                    <SortHead label="Lớp học" sortKey="code" state={state} onSort={list.toggleSort} />
                                    <TableHead>Khu vực</TableHead>
                                    <TableHead>Đối tượng</TableHead>
                                    <SortHead label="Chương trình đào tạo" sortKey="program" state={state} onSort={list.toggleSort} />
                                    <TableHead>Quản lý lớp</TableHead>
                                    <SortHead label="Sĩ số" sortKey="trainees" state={state} onSort={list.toggleSort} />
                                    <SortHead label="Ngày bắt đầu" sortKey="startDate" state={state} onSort={list.toggleSort} />
                                    <TableHead>Giảng viên chính</TableHead>
                                    <SortHead label="Trạng thái" sortKey="status" state={state} onSort={list.toggleSort} />
                                    <TableHead className="w-20 text-center">Thao tác</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {slice.items.map((item, index) => (
                                    <TableRow key={item.id} className={selectedIds.has(item.id) ? "bg-muted/30" : ""}>
                                        <TableCell>
                                            <Checkbox
                                                checked={selectedIds.has(item.id)}
                                                onCheckedChange={(checked) => handleToggleSelect(item.id, Boolean(checked))}
                                                aria-label={`Chọn lớp ${classTitle(item)}`}
                                            />
                                        </TableCell>
                                        <TableCell className="text-muted-foreground font-medium">{slice.from + index}</TableCell>
                                        <TableCell>
                                            {item.isActive === false ? <span className="font-medium">{classTitle(item)}</span> :
                                            <Link
                                                to={`/classes/${item.id}`}
                                                state={{ listSearch: list.queryString }}
                                                className="font-medium text-blue-800 hover:underline dark:text-blue-300"
                                            >
                                                {classTitle(item)}
                                            </Link>
                                            }
                                            {item.code && item.name && item.code !== item.name ? (
                                                <div className="max-w-64 truncate text-xs text-muted-foreground">{item.name}</div>
                                            ) : null}
                                            {state.urgent && urgentClasses.has(item.id) && <Link to={`/classes/${item.id}?tab=info`}
                                                state={{ listSearch: list.queryString }} className="block text-xs text-amber-700 dark:text-amber-300">
                                                Còn {urgentClasses.get(item.id)!.daysUntilStart} ngày · {urgentClasses.get(item.id)!.readiness.ready}/{urgentClasses.get(item.id)!.readiness.checks.length} điều kiện sẵn sàng
                                            </Link>}
                                        </TableCell>
                                        <TableCell>
                                            {item.site || <Unavailable />}
                                        </TableCell>
                                        <TableCell>
                                            {trainingValue(item.traineeType) || <Unavailable />}
                                        </TableCell>
                                        <TableCell>{item.program || classProgramLabel(item.programId)}</TableCell>
                                        <TableCell>
                                            {item.classAdmin || <Unavailable />}
                                        </TableCell>
                                        <TableCell>
                                            {item.enrolledTrainees != null ? (
                                                <span className="font-semibold text-foreground">
                                                    {item.enrolledTrainees} / {item.plannedSize ?? "—"}
                                                </span>
                                            ) : item.plannedSize != null ? (
                                                <>
                                                    <span className="text-muted-foreground" title="Chưa có số liệu học viên">
                                                        —
                                                    </span>{" "}
                                                    / {item.plannedSize}
                                                </>
                                            ) : (
                                                <Unavailable />
                                            )}
                                        </TableCell>
                                        <TableCell>{item.startDate ? formatDate(item.startDate) : <Unavailable />}</TableCell>
                                        <TableCell>
                                            {item.masterTrainer || <Unavailable />}
                                        </TableCell>
                                        <TableCell>
                                            <ClassStatusBadge status={item.status} />
                                        </TableCell>
                                        <TableCell className="text-center">
                                            <RowActions
                                                item={item}
                                                listSearch={list.queryString}
                                                onEdit={handleOpenEdit}
                                                onDelete={handleOpenDelete}
                                                onDuplicate={handleDuplicate}
                                                canDuplicate={hasPermission("CLASS_CREATE")}
                                                onRestore={item => { restore.reset(); setRestoringClass(item); }}
                                                onHistory={setHistoryClass}
                                                canRestore={hasPermission("CLASS_UPDATE")}
                                            />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>

                        <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm sm:px-5">
                            <p className="text-muted-foreground" aria-live="polite">
                                Hiển thị {slice.from}–{slice.to} trên {visible.length} lớp
                            </p>
                            <div className="flex flex-wrap items-center gap-3">
                                <label className="flex items-center gap-2 text-muted-foreground">
                                    Số dòng mỗi trang
                                    <NativeSelect
                                        className="h-8 w-[4.5rem]"
                                        value={pageSize}
                                        onChange={(event) => list.setPageSize(Number(event.target.value))}
                                    >
                                        {PAGE_SIZES.map((size) => (
                                            <option key={size} value={size}>
                                                {size}
                                            </option>
                                        ))}
                                    </NativeSelect>
                                </label>
                                <span className="text-muted-foreground">
                                    Trang {slice.page + 1}/{slice.totalPages}
                                </span>
                                <div className="flex gap-1">
                                    <Button variant="outline" size="sm" disabled={slice.page === 0} onClick={() => list.setPage(slice.page - 1)}>
                                        Trang trước
                                    </Button>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={slice.page + 1 >= slice.totalPages}
                                        onClick={() => list.setPage(slice.page + 1)}
                                    >
                                        Trang sau
                                    </Button>
                                </div>
                            </div>
                        </footer>
                    </>
                )}
            </section>

            {/* Create Class Modal */}
            <Dialog open={Boolean(restoringClass)} onOpenChange={open => { if (!open && !restore.isPending) setRestoringClass(null); }}>
                <DialogContent><DialogHeader><DialogTitle>Khôi phục lớp học</DialogTitle>
                    <DialogDescription>Khôi phục lớp {restoringClass?.code}? ID và dữ liệu được bảo toàn; học viên, lịch học và quan hệ đã vô hiệu hóa không được tự động bật lại.</DialogDescription>
                </DialogHeader>
                    {restore.isError && <p role="alert" className="text-sm text-destructive">Không thể khôi phục lớp. Vui lòng kiểm tra mã lớp, trạng thái, sĩ số và lịch học.</p>}
                    <DialogFooter>
                        <Button variant="outline" disabled={restore.isPending} onClick={() => setRestoringClass(null)}>Hủy</Button>
                        <Button disabled={restore.isPending || !restoringClass} onClick={() => restoringClass && restore.mutate(restoringClass.id)}>
                            {restore.isPending ? "Đang khôi phục..." : "Xác nhận khôi phục"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <Dialog open={Boolean(historyClass)} onOpenChange={open => { if (!open) setHistoryClass(null); }}>
                <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Lịch sử lớp {historyClass?.code}</DialogTitle></DialogHeader>
                    {historyClass && <ClassHistory classId={historyClass.id} />}
                </DialogContent>
            </Dialog>
            <ClassModal
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                classItem={null}
                cloneSource={cloneSource}
                existingClasses={data ?? []}
            />

            {/* Edit Class Modal */}
            <ClassModal
                open={editModalOpen}
                onOpenChange={setEditModalOpen}
                classItem={editingClass}
                existingClasses={data ?? []}
            />

            {/* Import Classes Modal */}
            <ClassImportModal
                open={importModalOpen}
                onOpenChange={setImportModalOpen}
            />

            {/* Delete Confirmation Dialog */}
            <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-bold flex items-center gap-2 text-red-600 dark:text-red-400">
                            <AlertTriangle className="size-5" /> Xác nhận ngừng sử dụng lớp
                        </DialogTitle>
                        <DialogDescription className="text-sm pt-2">
                            Bạn có chắc chắn muốn xóa lớp học <strong>{deletingClass?.code}</strong> ({deletingClass?.name}) không?
                            Lớp sẽ được ngừng sử dụng. Dữ liệu được bảo toàn và có thể khôi phục khi thỏa các điều kiện.
                        </DialogDescription>
                    </DialogHeader>

                    {deleteError && (
                        <div className="p-3 text-xs rounded-lg bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300">
                            {deleteError}
                        </div>
                    )}

                    <DialogFooter className="gap-2 sm:gap-0 pt-3">
                        <Button variant="outline" onClick={() => setDeleteModalOpen(false)} disabled={isDeleting}>
                            Hủy
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleConfirmDelete}
                            disabled={isDeleting}
                            className="bg-red-600 hover:bg-red-700 text-white"
                        >
                            {isDeleting ? "Đang xử lý..." : "Ngừng sử dụng"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </MainLayout>
    );
}
