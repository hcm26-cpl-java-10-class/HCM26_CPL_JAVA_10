import { useEffect, useState } from "react";
import {
  AlertCircle,
  Edit2,
  MoreVertical,
  Plus,
  Power,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { MainLayout } from "@/components/layout/MainLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePermissions } from "@/hooks/usePermissions";
import {
  useTechnicalGroupList,
  useTechnicalGroupMutations,
} from "@/hooks/useTechnicalGroups";
import type { TechnicalGroupItem } from "@/types/features/technical-group";
import { describeApiError } from "@/utils/api-error.utils";
import { TechnicalGroupFormDialog } from "./components/TechnicalGroupFormDialog";
import { TechnicalGroupDeleteDialog } from "./components/TechnicalGroupDeleteDialog";

const PAGE_SIZE = 10;

export default function TechnicalGroupManagementPage() {
  const { canAccessResource } = usePermissions();
  const canCreate = canAccessResource("TECHNICAL_GROUP", "CREATE");
  const canUpdate = canAccessResource("TECHNICAL_GROUP", "UPDATE");
  const canDelete = canAccessResource("TECHNICAL_GROUP", "DELETE");

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [page, setPage] = useState(0);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<TechnicalGroupItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TechnicalGroupItem | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(0);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, isFetching, isError, error, refetch } = useTechnicalGroupList({
    page,
    size: PAGE_SIZE,
    search: debouncedSearch.trim() || undefined,
    isActive: statusFilter === "ALL" ? undefined : statusFilter === "ACTIVE",
    sort: "displayOrder,asc",
  });

  const { toggleTechnicalGroupStatus } = useTechnicalGroupMutations();

  const groups = data?.content ?? [];
  const totalPages = data?.totalPages || 1;
  const totalElements = data?.totalElements ?? 0;

  const handleOpenCreate = () => {
    setEditingGroup(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (group: TechnicalGroupItem) => {
    setEditingGroup(group);
    setIsFormOpen(true);
  };

  const handleToggleStatus = async (group: TechnicalGroupItem) => {
    const nextActive = !group.isActive;
    try {
      await toggleTechnicalGroupStatus.mutateAsync({ id: group.id, active: nextActive });
      toast.success(
        `Technical group ${group.name} ${nextActive ? "activated" : "deactivated"}`
      );
    } catch (err) {
      toast.error(describeApiError(err, "Failed to update technical group status").message);
    }
  };

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setStatusFilter("ALL");
    setPage(0);
  };

  return (
    <MainLayout
      pathName={{
        training: "Training Management",
        "technical-groups": "Technical Groups",
      }}
    >
      <div className="flex-1 flex flex-col space-y-4">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3.5 border-b border-slate-200 dark:border-slate-800 gap-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-800 dark:text-slate-100 shadow-xs shrink-0">
              <Tag className="size-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Technical Groups
                </h1>
                <Badge
                  variant="outline"
                  className="text-[11px] font-semibold bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700"
                >
                  Training Catalog
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Manage technical specializations shared across Topics and Training Programs
              </p>
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Group List
            </span>
            <Badge
              variant="secondary"
              className="text-xs px-2 py-0.5 font-mono bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {totalElements} {totalElements === 1 ? "entry" : "entries"}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
              <Input
                placeholder="Search code or name..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="pl-9 pr-8 w-64 bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700 text-sm"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-0.5 rounded"
                  title="Clear search"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter(v as "ALL" | "ACTIVE" | "INACTIVE");
                setPage(0);
              }}
            >
              <SelectTrigger className="w-[140px] h-9 text-xs bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Status</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>

            {(searchInput || statusFilter !== "ALL") && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="text-xs text-slate-600 gap-1"
              >
                <RefreshCw className="size-3.5" />
                Reset
              </Button>
            )}

            {canCreate && (
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreate}
                className="gap-1.5 bg-slate-900 hover:bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <Plus className="size-4" /> Add Group
              </Button>
            )}
          </div>
        </div>

        {isError && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-xs text-slate-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-slate-700" />
              <span>{describeApiError(error, "Failed to load technical groups").message}</span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              className="h-7 text-xs bg-white border-slate-300"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Table */}
        <div className="bg-white dark:bg-slate-950 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-xs w-10">
                    #
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-xs w-40">
                    Code
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-xs w-52">
                    Name
                  </th>
                  <th className="text-center px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-xs w-24">
                    Order
                  </th>
                  <th className="text-center px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-xs w-36">
                    Usage
                  </th>
                  <th className="text-left px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-xs">
                    Description
                  </th>
                  <th className="text-center px-4 py-3 font-semibold text-slate-600 dark:text-slate-300 text-xs w-28">
                    Status
                  </th>
                  {(canUpdate || canDelete) && <th className="w-12" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {isLoading || isFetching ? (
                  <tr>
                    <td
                      colSpan={canUpdate || canDelete ? 8 : 7}
                      className="text-center py-16 text-slate-500"
                    >
                      <RefreshCw className="size-5 animate-spin mx-auto mb-2 text-slate-500" />
                      Loading technical groups...
                    </td>
                  </tr>
                ) : groups.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canUpdate || canDelete ? 8 : 7}
                      className="text-center py-16 text-slate-400 text-sm"
                    >
                      No technical groups found
                    </td>
                  </tr>
                ) : (
                  groups.map((group, idx) => (
                    <tr
                      key={group.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors"
                    >
                      <td className="px-4 py-3 text-slate-500 text-xs">
                        {page * PAGE_SIZE + idx + 1}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                          {group.code}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100">
                        {group.name}
                      </td>
                      <td className="px-4 py-3 text-center font-mono text-xs text-slate-600 dark:text-slate-400">
                        {group.displayOrder ?? 0}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
                          {`${group.topicCount ?? 0} topics \u2022 ${group.programCount ?? 0} programs`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate">
                        {group.description || "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          disabled={!canUpdate}
                          onClick={() => canUpdate && void handleToggleStatus(group)}
                          title={canUpdate ? "Click to toggle status" : undefined}
                          className={canUpdate ? "cursor-pointer" : "cursor-default"}
                        >
                          {group.isActive ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900">
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700">
                              Inactive
                            </span>
                          )}
                        </button>
                      </td>
                      {(canUpdate || canDelete) && (
                        <td className="px-2 py-3 text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Actions for ${group.name}`}
                                className="size-7 text-slate-500 hover:text-slate-800"
                              >
                                <MoreVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                              {canUpdate && (
                                <>
                                  <DropdownMenuItem
                                    onClick={() => handleOpenEdit(group)}
                                    className="gap-2 text-xs"
                                  >
                                    <Edit2 className="size-3.5 text-slate-600" /> Edit Group
                                  </DropdownMenuItem>
                                  <DropdownMenuItem
                                    onClick={() => void handleToggleStatus(group)}
                                    className="gap-2 text-xs"
                                  >
                                    <Power className="size-3.5 text-slate-600" />
                                    {group.isActive ? "Deactivate" : "Activate"}
                                  </DropdownMenuItem>
                                </>
                              )}
                              {canUpdate && canDelete && <DropdownMenuSeparator />}
                              {canDelete && (
                                <DropdownMenuItem
                                  onClick={() => setDeleteTarget(group)}
                                  className="gap-2 text-xs text-slate-800 dark:text-slate-200"
                                >
                                  <Trash2 className="size-3.5" /> Delete Group
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-500">
            <span>
              Showing {groups.length > 0 ? page * PAGE_SIZE + 1 : 0} to{" "}
              {Math.min((page + 1) * PAGE_SIZE, totalElements)} of {totalElements} entries
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-3 text-xs"
                disabled={page <= 0}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <span className="px-2 font-medium">
                {page + 1} / {Math.max(1, totalPages)}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="h-7 px-3 text-xs"
                disabled={page >= totalPages - 1}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>

        <TechnicalGroupFormDialog
          open={isFormOpen}
          onOpenChange={(open) => {
            setIsFormOpen(open);
            if (!open) setEditingGroup(null);
          }}
          editingGroup={editingGroup}
        />

        <TechnicalGroupDeleteDialog
          group={deleteTarget}
          onClose={() => setDeleteTarget(null)}
        />
      </div>
    </MainLayout>
  );
}
