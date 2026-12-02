import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2, Users } from "lucide-react";
import { toast } from "sonner";
import { teamAllocationApi } from "@/api/features/team-allocation.api";
import type { AllocationTeam, TeamMemberRole } from "@/types/features/team-allocation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { getWorkspaceError } from "./workspace.shared";

const ROLE_ORDER: TeamMemberRole[] = ["PM", "BA", "QA", "DEV"];

/**
 * Lets a teacher (TEAM_UPDATE) suggest/update the project roles of the team
 * workspace they are responsible for. Program Manager and Mentor screens keep
 * using the allocation workspace.
 */
export function WorkspaceRoleDialog({
  open,
  onOpenChange,
  workspaceId,
  classId,
  allocationSessionId,
  teamId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: number;
  classId: number;
  allocationSessionId: number;
  teamId: number;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<number, TeamMemberRole[]>>({});
  const canLoad = Number.isSafeInteger(classId) && classId > 0
    && Number.isSafeInteger(allocationSessionId) && allocationSessionId > 0;
  const teamsQuery = useQuery({
    queryKey: ["team-allocation", "teams", classId, allocationSessionId],
    queryFn: () => teamAllocationApi.getTeams(classId, allocationSessionId),
    enabled: open && canLoad,
    retry: false,
  });
  const team = useMemo<AllocationTeam | undefined>(
    () => teamsQuery.data?.teams.find((item) => item.teamId === teamId),
    [teamsQuery.data, teamId],
  );
  const allowMultiRole = team?.allowMultiRole ?? true;
  const mutation = useMutation({
    mutationFn: (target: AllocationTeam) => teamAllocationApi.updateTeamRoles(
      classId,
      allocationSessionId,
      teamId,
      {
        expectedVersion: target.version,
        members: (target.members ?? []).map((member) => ({
          memberId: member.memberId,
          roles: draft[member.memberId]
            ?? member.roles
            ?? (member.role ? [member.role as TeamMemberRole] : []),
        })),
      },
    ),
    onSuccess: async () => {
      toast.success("Đã cập nhật vai trò của nhóm.");
      setDraft({});
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["workspace-members", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["team-allocation", "teams", classId, allocationSessionId] }),
      ]);
      onOpenChange(false);
    },
    onError: (error) => toast.error(getWorkspaceError(error)),
  });

  function toggleRole(memberId: number, role: TeamMemberRole, current: TeamMemberRole[]) {
    const next = !allowMultiRole
      ? (current[0] === role ? [] : [role])
      : current.includes(role) ? current.filter((item) => item !== role) : [...current, role];
    setDraft((previous) => ({ ...previous, [memberId]: next }));
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) setDraft({}); onOpenChange(next); }}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Gợi ý / cập nhật vai trò nhóm</DialogTitle>
          <DialogDescription>
            Vai trò được lưu vào phân bổ dự án của nhóm. Chỉ áp dụng cho nhóm bạn phụ trách.
          </DialogDescription>
        </DialogHeader>

        {!canLoad ? (
          <p className="text-sm text-muted-foreground">Workspace này chưa được gắn với phiên phân bổ nhóm.</p>
        ) : teamsQuery.isLoading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Đang tải thành viên nhóm…
          </div>
        ) : teamsQuery.isError ? (
          <div role="alert" className="space-y-3 py-2">
            <p className="flex items-start gap-2 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" /> {getWorkspaceError(teamsQuery.error)}
            </p>
            <Button variant="outline" size="sm" onClick={() => void teamsQuery.refetch()}>Thử lại</Button>
          </div>
        ) : !team ? (
          <p className="text-sm text-muted-foreground">Không tìm thấy nhóm của workspace này trong phiên phân bổ.</p>
        ) : (team.members ?? []).length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Users className="size-4" /> Nhóm chưa có thành viên.
          </p>
        ) : (
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {(team.members ?? []).map((member) => {
              const current = draft[member.memberId] ?? member.roles ?? [];
              return (
                <div key={member.memberId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{member.fullName}</p>
                    <p className="text-xs text-muted-foreground">{member.userCode ?? `#${member.memberId}`}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_ORDER.map((role) => {
                      const selected = current.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleRole(member.memberId, role, current)}
                          className={cn(
                            "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                            selected
                              ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900"
                              : "border-slate-300 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800",
                          )}
                        >
                          {role}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            {!allowMultiRole && (
              <p className="text-xs text-muted-foreground">Mẫu dự án này chỉ cho phép một vai trò cho mỗi thành viên.</p>
            )}
          </div>
        )}

        {mutation.isError && (
          <p role="alert" className="text-sm text-destructive">{getWorkspaceError(mutation.error)}</p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={mutation.isPending}>Hủy</Button>
          <Button
            onClick={() => { if (team) mutation.mutate(team); }}
            disabled={!team || mutation.isPending}
          >
            {mutation.isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            Lưu vai trò
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
