import { useQuery } from "@tanstack/react-query";
import { FolderTree, GitBranch, LayoutTemplate } from "lucide-react";
import { Link } from "react-router-dom";
import { projectTemplateApi } from "@/api/features/project-template.api";
import { Badge } from "@/components/ui/badge";
import { usePermissions } from "@/hooks/usePermissions";
import type { ProjectTemplateDTO } from "@/types/features/project-template";

export function ProjectTemplateKind({ parentTemplateId }: { parentTemplateId?: number | null }) {
  const module = parentTemplateId != null;
  const Icon = module ? GitBranch : LayoutTemplate;
  return <Badge variant="outline" className={"shrink-0 gap-1 text-[10px] " + (module
    ? "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300"
    : "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300")}>
    <Icon className="size-3" aria-hidden="true" />{module ? "Module" : "Master"}
  </Badge>;
}

/** Resolve by parent ID: the parent can be on another page or excluded by the active search. */
export function ProjectTemplateParent({ parentId }: { parentId: number }) {
  const { user, activeRole, hasPermission } = usePermissions();
  const canRead = (activeRole === "ADMIN" || activeRole === "PROGRAM_MANAGER") && hasPermission("PROJECT_TEMPLATE_READ");
  const parent = useQuery({
    // Share the existing detail cache, scoped to the signed-in user and role.
    queryKey: ["project-templates", user.email, activeRole, "detail", String(parentId)],
    queryFn: ({ signal }) => projectTemplateApi.getById(String(parentId), signal),
    enabled: canRead,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const data = canRead ? parent.data : undefined;
  const label = data ? `${data.name} (${data.code})` : `Template #${parentId}`;
  return <div className="min-w-0 text-xs">
    <p className="flex min-w-0 items-center gap-1.5">
      <span className="shrink-0 text-muted-foreground">Parent:</span>
      <Link to={`/project-templates/${parentId}/detail?tab=modules`} onClick={event => event.stopPropagation()}
        title={`View module structure of ${label}`} className="truncate font-medium text-indigo-700 hover:underline dark:text-indigo-300">
        {label}
      </Link>
    </p>
    {canRead && parent.isPending && <p role="status" className="mt-0.5 text-[11px] text-muted-foreground">Loading parent…</p>}
    {(!canRead || parent.isError) && <p className="mt-0.5 text-[11px] text-muted-foreground">Parent details unavailable.</p>}
  </div>;
}

function ModuleStructureLink({ template }: { template: ProjectTemplateDTO }) {
  const { user, activeRole, hasPermission } = usePermissions();
  const canRead = (activeRole === "ADMIN" || activeRole === "PROGRAM_MANAGER") && hasPermission("PROJECT_TEMPLATE_READ");
  const hierarchy = useQuery({
    queryKey: ["project-templates", user.email, activeRole, "hierarchy", template.id, undefined],
    queryFn: ({ signal }) => projectTemplateApi.getHierarchy(template.id, undefined, signal),
    enabled: canRead,
    retry: false,
    refetchOnWindowFocus: false,
  });
  if (!canRead) return null;
  if (hierarchy.isPending) return <p role="status" className="text-[11px] text-muted-foreground">Loading module structure…</p>;
  if (hierarchy.isError) return <p className="text-[11px] text-muted-foreground">Module structure unavailable.</p>;
  if (!hierarchy.data?.modules.length) return null;
  return <Link to={`/project-templates/${template.id}/detail?tab=modules`} onClick={event => event.stopPropagation()}
    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-indigo-700 hover:underline dark:hover:text-indigo-300">
    <FolderTree className="size-3.5" aria-hidden="true" />View module structure ({hierarchy.data.modules.length})
  </Link>;
}

export function ProjectTemplateIdentity({ template }: { template: ProjectTemplateDTO & { versionId?: number | null } }) {
  return <div className={"min-w-0 space-y-1.5 py-1 " + (template.parentTemplateId != null
    ? "ml-5 border-l-2 border-violet-200 pl-3 dark:border-violet-800" : "")}>
    <div className="flex min-w-0 items-center gap-2">
      <ProjectTemplateKind parentTemplateId={template.parentTemplateId} />
      <Link to={`/project-templates/${template.id}/detail`} title={template.name} onClick={event => event.stopPropagation()}
        className="truncate font-semibold hover:text-primary hover:underline">{template.name}</Link>
    </div>
    {template.parentTemplateId != null ? <ProjectTemplateParent parentId={template.parentTemplateId} />
      : <ModuleStructureLink template={template} />}
  </div>;
}
