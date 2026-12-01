import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, X } from "lucide-react";
import { toast } from "sonner";
import { workspaceGitApi } from "@/api/features/workspace-git.api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import { errorMessage } from "./validation-status";

const NONE = "__none";

/** A commit or pull request of the development insights to link (ids of the read model). */
export interface LinkableActivity {
  type: "COMMIT" | "PULL_REQUEST";
  id: number;
  title: string;
  /** "a1b2c3d" or "#12". */
  reference: string;
  reason?: string;
}

/**
 * WS-GH-03: "Link task" of the Unmapped and Compliance views. The manager picks a project and an active task
 * of the Workspace; the link is saved as MANUAL (with who and when), and every Git view refreshes.
 */
export function LinkTaskDialog({ workspaceId, activity, initialProjectId, onClose }: {
  workspaceId: number;
  activity?: LinkableActivity;
  initialProjectId?: number;
  onClose: () => void;
}) {
  return <Dialog open={activity != null} onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="sm:max-w-xl">
      {/* Remounted per activity, so the picks of a previous one never leak into the next. */}
      {activity && <LinkTaskForm key={`${activity.type}:${activity.id}`} workspaceId={workspaceId} activity={activity}
        initialProjectId={initialProjectId} onClose={onClose} />}
    </DialogContent>
  </Dialog>;
}

function LinkTaskForm({ workspaceId, activity, initialProjectId, onClose }: {
  workspaceId: number; activity: LinkableActivity; initialProjectId?: number; onClose: () => void;
}) {
  const { user, activeRole } = usePermissions();
  const client = useQueryClient();
  const [projectId, setProjectId] = useState(initialProjectId);
  const [taskId, setTaskId] = useState<number>();
  const [search, setSearch] = useState("");
  const projects = useQuery({
    queryKey: ["git-activity", "filters", workspaceId, user.email, activeRole, "link-task"],
    queryFn: ({ signal }) => workspaceGitApi.activityFilters(workspaceId, undefined, signal),
    retry: false,
  });
  const tasks = useQuery({
    queryKey: ["git-activity", "unmapped-task-options", workspaceId, projectId, search, user.email, activeRole],
    queryFn: ({ signal }) => workspaceGitApi.unmappedTaskOptions(workspaceId, projectId, search.trim() || undefined, signal),
    enabled: projectId !== undefined,
    retry: false,
  });
  const link = useMutation({
    mutationFn: () => workspaceGitApi.linkUnmappedActivity(workspaceId, { type: activity.type, activityId: activity.id, taskId: taskId! }),
    onSuccess: async () => {
      toast.success("Linked to the task.");
      onClose();
      await Promise.all([
        client.invalidateQueries({ queryKey: ["git-activity"] }),
        client.invalidateQueries({ queryKey: ["git-integration"] }),
      ]);
    },
  });
  return <>
    <DialogHeader>
      <DialogTitle>Link to a task</DialogTitle>
      <DialogDescription>Choose a project and an active task of this workspace. The link is saved as manual, with your name and the time.</DialogDescription>
    </DialogHeader>
    <div className="space-y-3">
      <div className="rounded-lg border bg-muted/30 p-3">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {activity.type === "COMMIT" ? "Commit" : "Pull request"} · <span className="font-mono normal-case">{activity.reference}</span>
        </p>
        <p className="mt-1 break-words text-sm font-medium">{activity.title}</p>
        {activity.reason && <p className="mt-1 text-xs text-muted-foreground">{activity.reason}</p>}
      </div>
      <Select value={projectId?.toString() ?? NONE} onValueChange={value => { setProjectId(value === NONE ? undefined : Number(value)); setTaskId(undefined); }}>
        <SelectTrigger aria-label="Project"><SelectValue placeholder="Choose a project" /></SelectTrigger>
        <SelectContent><SelectItem value={NONE}>Choose a project</SelectItem>{(projects.data?.projects ?? []).map(project =>
          <SelectItem key={project.id} value={String(project.id)}>{project.name}</SelectItem>)}</SelectContent>
      </Select>
      <Input aria-label="Search tasks" placeholder="Search active tasks…" value={search}
        onChange={event => setSearch(event.target.value)} disabled={projectId === undefined} />
      {tasks.isError && <p role="alert" className="text-sm text-destructive">{errorMessage(tasks.error, "Tasks could not be loaded.")}</p>}
      {tasks.isPending && projectId !== undefined ? <Skeleton className="h-9 w-full" />
        : <Select value={taskId?.toString() ?? NONE} onValueChange={value => setTaskId(value === NONE ? undefined : Number(value))}
          disabled={projectId === undefined || !tasks.data?.tasks.length}>
          <SelectTrigger aria-label="Task"><SelectValue placeholder="Choose a task" /></SelectTrigger>
          <SelectContent><SelectItem value={NONE}>Choose a task</SelectItem>{(tasks.data?.tasks ?? []).map(task =>
            <SelectItem key={task.id} value={String(task.id)}>#{task.id} · {task.title}</SelectItem>)}</SelectContent>
        </Select>}
      {projectId !== undefined && tasks.isSuccess && tasks.data.tasks.length === 0
        && <p className="text-xs text-muted-foreground">No active task matches this project and search.</p>}
      {link.isError && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-2 text-sm text-destructive">
        {errorMessage(link.error, "The link could not be saved.")}</p>}
    </div>
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onClose} disabled={link.isPending}><X />Cancel</Button>
      <Button type="button" disabled={!taskId || link.isPending} onClick={() => link.mutate()}>
        <Link2 />{link.isPending ? "Saving…" : "Link task"}
      </Button>
    </DialogFooter>
  </>;
}
