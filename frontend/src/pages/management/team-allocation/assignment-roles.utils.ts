import type { AssignmentMember, AssignmentRole, AssignmentRolePolicy, AssignmentTeam } from "@/types/features/project-assignment";

export type MemberRoleChoices = Record<number, AssignmentRole[]>;

export function assignmentMemberRoles(member: AssignmentMember, choices: MemberRoleChoices): AssignmentRole[] {
  return choices[member.memberId] ?? member.roles;
}

export function mergeAssignmentRolePolicies(policies: AssignmentRolePolicy[]): AssignmentRolePolicy {
  const quotas = new Map<AssignmentRole, AssignmentRolePolicy["quotas"][number]>();
  for (const policy of policies) {
    for (const quota of policy.quotas) {
      const previous = quotas.get(quota.role);
      quotas.set(quota.role, previous ? {
        role: quota.role, min: Math.max(previous.min, quota.min), max: Math.min(previous.max, quota.max),
      } : quota);
    }
  }
  quotas.set("PM", { role: "PM", min: 1, max: 1 });
  return { allowMultiRole: policies.every(policy => policy.allowMultiRole), quotas: [...quotas.values()] };
}

export function changeAssignmentMemberRoles(
  team: AssignmentTeam, choices: MemberRoleChoices, memberId: number, selected: AssignmentRole[],
): MemberRoleChoices {
  const next = { ...choices, [memberId]: [...new Set(selected)] };
  if (selected.includes("PM")) {
    for (const member of team.members) {
      if (member.memberId === memberId) continue;
      const previous = assignmentMemberRoles(member, choices);
      if (previous.includes("PM")) next[member.memberId] = previous.filter(role => role !== "PM");
    }
  }
  return next;
}

export function assignmentRoleErrors(
  team: AssignmentTeam, policy: AssignmentRolePolicy, choices: MemberRoleChoices, leaderId: number | null,
): string[] {
  const errors: string[] = [];
  if (!team.members.some(member => member.memberId === leaderId)) {
    errors.push(team.status === "DRAFT" ? "Chọn Leader cho Team." : "Chọn một Leader đang hoạt động trong màn Phân nhóm dự án.");
  }
  const counts = new Map<AssignmentRole, number>();
  for (const member of team.members) {
    const selected = [...new Set(assignmentMemberRoles(member, choices))];
    if (!selected.length) errors.push(`Chọn vai trò cho ${member.name}.`);
    else if (!policy.allowMultiRole && selected.length !== 1) errors.push(`${member.name} cần có đúng một vai trò.`);
    selected.forEach(role => counts.set(role, (counts.get(role) ?? 0) + 1));
  }
  if (counts.get("PM") !== 1) errors.push(`Team cần đúng 1 PM, hiện có ${counts.get("PM") ?? 0}.`);
  for (const quota of policy.quotas) {
    if (quota.role === "PM") continue;
    const count = counts.get(quota.role) ?? 0;
    if (count < quota.min) errors.push(`${quota.role} cần ít nhất ${quota.min} người, hiện có ${count}.`);
    else if (count > quota.max) errors.push(`${quota.role} cho phép tối đa ${quota.max} người, hiện có ${count}.`);
  }
  return errors;
}
