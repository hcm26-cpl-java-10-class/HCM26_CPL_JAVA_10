import { templateCategoryApi } from "@/api/features/project-template-category.api";
import ActionButton from "@/components/datatable/common/ActionButton";
import { useProTable } from "@/components/datatable/hook/useProTable";
import { ProTable } from "@/components/datatable/ProTable";
import { SearchInput } from "@/components/datatable/toolbar/SearchInput";
import { MainLayout } from "@/components/layout/MainLayout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/usePermissions";
import type { TemplateCategory } from "@/types/features/project-template-category";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, ArrowUpDown, LockKeyhole, Pencil, Plus, RefreshCw, Tags, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { getTemplateError } from "../project-template/project-template.utils";
import { CategoryDialog, type CategoryAction } from "./CategoryDialog";
import { categorySchema } from "./category.schema";

export default function ProjectTemplateCategoryPage() {
  const { user, activeRole, hasPermission } = usePermissions();
  const manager = activeRole === "ADMIN" || activeRole === "PROGRAM_MANAGER";
  const canRead = manager && hasPermission("PROJECT_TEMPLATE_CATEGORY_READ");
  const canCreate = manager && hasPermission("PROJECT_TEMPLATE_CATEGORY_CREATE");
  const canUpdate = manager && hasPermission("PROJECT_TEMPLATE_CATEGORY_UPDATE");
  const canDelete = manager && hasPermission("PROJECT_TEMPLATE_CATEGORY_DELETE");
  const client = useQueryClient();
  const [action, setAction] = useState<CategoryAction | null>(null);
  const table = useProTable(templateCategoryApi, categorySchema, {
    queryKeyRoot: "project-template-categories",
    queryKeyParts: [user.email, activeRole], enabled: canRead, retry: false,
    searchDebounceMs: 300,
    permissionOverrides: { canRead, canCreate: false, canUpdate: false, canDelete: false, canImport: false, canExport: false },
  });
  const mutation = useMutation({
    mutationFn: async ({ action, name }: { action: CategoryAction; name: string }) => {
      if (action.mode === "create") return templateCategoryApi.create({ name });
      if (action.mode === "edit") return templateCategoryApi.update(action.category.name, { name });
      return templateCategoryApi.delete(action.category.name);
    },
    onSuccess: async (_result, variables) => {
      setAction(null);
      table.setPage(0);
      // Both manual and AI forms use the existing project-templates/options query.
      await Promise.all([
        client.invalidateQueries({ queryKey: ["project-template-categories"] }),
        client.invalidateQueries({ queryKey: ["project-templates"] }),
      ]);
      toast.success(variables.action.mode === "delete" ? "Category deleted" : "Category saved");
    },
  });
  const open = (next: CategoryAction) => { mutation.reset(); setAction(next); };
  const controls = {
    ...table,
    setSearch: (value: string) => { table.setPage(0); table.setSearch(value); },
    setFilters: (value: Record<string, unknown>) => { table.setPage(0); table.setFilters(value); },
    clearFilters: () => { table.setPage(0); table.clearFilters(); },
    toggleSort: (field: string) => { table.setPage(0); table.toggleSort(field); },
    clearSort: () => { table.setPage(0); table.clearSort(); },
  };
  const reason = (row: TemplateCategory) => row.source === "SHARED" ? "Shared categories are read-only."
    : row.templateCount > 0 ? "Used by existing templates; renaming and deletion are disabled."
    : row.source === "IN_USE" ? "Preserved from existing templates." : "Available to manual and AI template creation.";

  return <MainLayout pathName={{ "project-template-categories": "Project Template Categories" }}>
    <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-muted/30 p-4 sm:p-5">
        <div className="flex min-w-0 flex-[1_1_20rem] items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"><Tags className="size-5" aria-hidden /></span>
          <div className="min-w-0"><h1 className="text-xl font-semibold tracking-tight">Project Template Categories</h1>
            <p className="mt-1 text-sm text-muted-foreground">Manage the categories used by manual and AI template creation in your tenant.</p></div>
        </div>
        {hasPermission("PROJECT_TEMPLATE_READ") && <Button variant="outline" size="sm" asChild><Link to="/project-templates"><ArrowLeft className="size-4" />Templates</Link></Button>}
      </header>
      {!canRead ? <Alert role="alert"><LockKeyhole /><AlertTitle>Access denied</AlertTitle>
        <AlertDescription>Admin or Program Manager access and category permissions are required within a valid tenant scope.</AlertDescription></Alert>
        : <>
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"><LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden />
            Shared categories are read-only. Categories used by existing templates are protected from renaming and deletion, including archived templates.</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchInput search={table.search} onSearchChange={controls.setSearch} compact />
            <div className="flex flex-wrap gap-2">
              {table.sortState.length > 0 && <Button variant="outline" size="sm" onClick={controls.clearSort}><ArrowUpDown className="size-4" />Clear sort</Button>}
              <Button variant="outline" size="sm" onClick={() => void table.refetch()} disabled={table.isFetching}><RefreshCw className="size-4" />Refresh</Button>
              {canCreate && <Button size="sm" onClick={() => open({ mode: "create" })}><Plus className="size-4" />Add category</Button>}
            </div>
          </div>
          <ProTable<TemplateCategory> table={controls} autoPageSize={false} hideToolbar responsiveCards selectable={false}
            renderFormModal={() => null} actionsColumnWidth={110}
            renderCell={(row, field) => {
              if (field.name === "name") return <div className="grid gap-1 py-1"><span className="break-words font-medium">{row.name}</span><span className="text-xs text-muted-foreground">{reason(row)}</span></div>;
              return undefined;
            }}
            renderRowActions={row => <>
              {canUpdate && <ActionButton tooltip={`Edit category ${row.name}`} disabled={!row.canEdit} onClick={() => open({ mode: "edit", category: row })} icon={<Pencil className="size-4" />} />}
              {canDelete && <ActionButton tooltip={`Delete category ${row.name}`} disabled={!row.canDelete} onClick={() => open({ mode: "delete", category: row })} icon={<Trash2 className="size-4" />} />}
            </>}
            renderError={<Alert role="alert" variant="destructive"><AlertCircle /><AlertTitle>Unable to load categories</AlertTitle><AlertDescription>
              <p>{getTemplateError(table.error).message}</p><Button variant="outline" size="sm" onClick={() => void table.refetch()}>Try again</Button>
            </AlertDescription></Alert>}
            renderEmpty={<div className="grid justify-items-center gap-2 py-12 text-center"><Tags className="size-8 text-muted-foreground" /><p className="font-medium">No categories found</p><p className="text-sm text-muted-foreground">Adjust your search and filters or add a category.</p></div>}
            showPagination={!table.error && !table.loading && table.total > 0} />
        </>}
      {action && <CategoryDialog key={`${action.mode}-${action.mode === "create" ? "" : action.category.name}`}
        action={action} pending={mutation.isPending} error={mutation.error} onClose={() => setAction(null)}
        onSubmit={name => mutation.mutate({ action, name })} />}
    </section>
  </MainLayout>;
}
