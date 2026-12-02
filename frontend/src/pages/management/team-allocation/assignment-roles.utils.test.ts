import { describe, expect, it } from "vitest";
import type { AssignmentRolePolicy, AssignmentTeam } from "@/types/features/project-assignment";
import { assignmentRoleErrors, changeAssignmentMemberRoles, mergeAssignmentRolePolicies } from "./assignment-roles.utils";

const team: AssignmentTeam = {
  id: 1, name: "Team One", memberCount: 2, status: "DRAFT", eligible: true, reason: null, version: 0,
  leaderMemberId: 11, assignedProjectName: null,
  members: [
    { memberId: 11, name: "Minh", userCode: "M1", roles: ["PM", "BA"] },
    { memberId: 12, name: "Linh", userCode: "M2", roles: ["DEV", "QA"] },
  ],
};
const policy: AssignmentRolePolicy = { allowMultiRole: true, quotas: [
  { role: "PM", min: 1, max: 1 }, { role: "BA", min: 1, max: 2 },
  { role: "DEV", min: 1, max: 2 }, { role: "QA", min: 1, max: 2 },
] };

describe("Assignment role selection", () => {
  it("accepts two members covering four roles when multi-role is enabled", () => {
    expect(assignmentRoleErrors(team, policy, {}, 11)).toEqual([]);
  });

  it("rejects the same selection when multi-role is disabled", () => {
    expect(assignmentRoleErrors(team, { ...policy, allowMultiRole: false }, {}, 11))
      .toEqual(expect.arrayContaining(["Minh cần có đúng một vai trò.", "Linh cần có đúng một vai trò."]));
  });

  it("requires exactly one PM independently of legacy quota bounds", () => {
    const legacy = { ...policy, quotas: [] };
    expect(assignmentRoleErrors(team, legacy, { 12: ["PM", "DEV", "QA"] }, 11))
      .toContain("Team cần đúng 1 PM, hiện có 2.");
    expect(assignmentRoleErrors(team, legacy, { 11: ["BA"] }, 11))
      .toContain("Team cần đúng 1 PM, hiện có 0.");
  });

  it("transfers PM while retaining secondary roles and does not mutate the roster", () => {
    const next = changeAssignmentMemberRoles(team, {}, 12, ["PM", "DEV", "QA"]);
    expect(next).toEqual({ 11: ["BA"], 12: ["PM", "DEV", "QA"] });
    expect(team.members[0].roles).toEqual(["PM", "BA"]);
    expect(assignmentRoleErrors(team, policy, next, 11)).toEqual([]);
  });

  it("requires choosing a new role for the former PM in single-role mode", () => {
    const single = { ...team, members: [
      { ...team.members[0], roles: ["PM"] as const }, { ...team.members[1], roles: ["DEV"] as const },
    ].map(member => ({ ...member, roles: [...member.roles] })) };
    const next = changeAssignmentMemberRoles(single, {}, 12, ["PM"]);
    expect(next[11]).toEqual([]);
    expect(assignmentRoleErrors(single, { allowMultiRole: false, quotas: [] }, next, 11)).toContain("Chọn vai trò cho Minh.");
  });

  it("counts a person only once toward the same role", () => {
    const required = { ...policy, quotas: [{ role: "DEV" as const, min: 2, max: 2 }] };
    expect(assignmentRoleErrors(team, required, { 12: ["DEV", "DEV", "QA"] }, 11))
      .toContain("DEV cần ít nhất 2 người, hiện có 1.");
  });

  it("combines requirements across modules and keeps exactly one PM", () => {
    const other: AssignmentRolePolicy = { allowMultiRole: false, quotas: [
      { role: "PM", min: 0, max: 5 }, { role: "DEV", min: 2, max: 3 },
    ] };
    const combined = mergeAssignmentRolePolicies([policy, other]);
    expect(combined.allowMultiRole).toBe(false);
    expect(combined.quotas).toContainEqual({ role: "PM", min: 1, max: 1 });
    expect(combined.quotas).toContainEqual({ role: "DEV", min: 2, max: 2 });
    expect(other.quotas[0]).toEqual({ role: "PM", min: 0, max: 5 });
  });
});
