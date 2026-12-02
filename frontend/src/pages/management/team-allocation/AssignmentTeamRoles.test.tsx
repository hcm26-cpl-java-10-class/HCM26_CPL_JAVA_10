import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AssignmentRolePolicy, AssignmentTeam } from "@/types/features/project-assignment";
import { AssignmentTeamRoles } from "./AssignmentTeamRoles";
import { assignmentRoleErrors, changeAssignmentMemberRoles, type MemberRoleChoices } from "./assignment-roles.utils";

const team: AssignmentTeam = {
  id: 1, name: "Team One", memberCount: 2, status: "DRAFT", eligible: true, reason: null, version: 0,
  leaderMemberId: 11, assignedProjectName: null, members: [
    { memberId: 11, name: "Minh", userCode: "M1", roles: ["PM", "BA"] },
    { memberId: 12, name: "Linh", userCode: "M2", roles: ["DEV", "QA"] },
  ],
};
const quotas: AssignmentRolePolicy["quotas"] = [{ role: "PM", min: 1, max: 1 }];

function Harness({ multiple }: { multiple: boolean }) {
  const [choices, setChoices] = useState<MemberRoleChoices>({});
  const policy = { allowMultiRole: multiple, quotas };
  return <AssignmentTeamRoles team={team} projectName="Two modules" policy={policy} choices={choices}
    leaderId={11} errors={assignmentRoleErrors(team, policy, choices, 11)} readOnly={false} onLeaderChange={vi.fn()}
    onChange={(id, selected) => setChoices(previous => changeAssignmentMemberRoles(team, previous, id, selected))} />;
}

describe("Assignment team role controls", () => {
  it("uses checkboxes and transfers PM without removing secondary roles or changing Leader", async () => {
    render(<Harness multiple />);
    expect(screen.getByRole("checkbox", { name: "PM · Vai trò của Minh" })).toBeChecked();
    await userEvent.click(screen.getByRole("checkbox", { name: "PM · Vai trò của Linh" }));
    expect(screen.getByRole("checkbox", { name: "PM · Vai trò của Minh" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "BA · Vai trò của Minh" })).toBeChecked();
    for (const role of ["PM", "DEV", "QA"]) {
      expect(screen.getByRole("checkbox", { name: `${role} · Vai trò của Linh` })).toBeChecked();
    }
    expect(screen.getByRole("combobox", { name: "Leader" })).toHaveValue("11");
    expect(screen.getByText("PM 1 · cần 1")).toBeVisible();
  });

  it("uses mutually exclusive radios when multi-role is disabled", async () => {
    render(<Harness multiple={false} />);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "PM · Vai trò của Minh" }));
    await userEvent.click(screen.getByRole("radio", { name: "DEV · Vai trò của Minh" }));
    expect(screen.getByRole("radio", { name: "PM · Vai trò của Minh" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "DEV · Vai trò của Minh" })).toBeChecked();
    expect(screen.getByText("Team cần đúng 1 PM, hiện có 0.")).toBeVisible();
  });
});
