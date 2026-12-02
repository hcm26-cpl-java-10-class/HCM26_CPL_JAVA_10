import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { projectAssignmentApi } from "@/api/features/project-assignment.api";
import type { AssignmentBrief, AssignmentBriefMilestone, AssignmentBriefNode } from "@/types/features/project-assignment";
import { MasterBriefDialog } from "./MasterBriefDialog";

vi.mock("@/api/features/project-assignment.api", () => ({ projectAssignmentApi: { brief: vi.fn() } }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ user: { email: "test@example.test" }, activeRole: "ADMIN" }) }));

const node: AssignmentBriefNode = {
  templateId: 1, code: "MASTER", name: "Demo Master", description: "Published project brief", technologyStack: "Java, React",
  level: "INTERMEDIATE", estimatedDurationWeeks: 4, minMembers: 4, maxMembers: 8,
  rolePolicy: { allowMultiRole: true, quotas: [
    { role: "PM", min: 1, max: 1 }, { role: "BA", min: 1, max: 2147483647 },
    { role: "DEV", min: 2, max: 4 }, { role: "QA", min: 0, max: 2147483647 },
  ] }, milestones: [], backlogItems: [{ title: "Sample backlog", description: null, suggestedRole: "DEV" }], modules: [],
};
const template = { id: 1, versionId: 2, version: "v1.0", code: "MASTER", name: "Demo Master" };

function milestone(title: string, criterion: string): AssignmentBriefMilestone {
  return { title, description: "Published deliverable", dueAfter: 2, dueUnit: "WEEKS", weight: 100, mandatory: true,
    checklist: [{ content: "Working implementation", mandatory: true }],
    rubric: { name: `${title} rubric`, version: "v1.0", description: "Published assessment criteria", totalMaxScore: 10, legacy: false,
      criteria: [{ code: "C1", name: criterion, description: "Verify the implementation", weight: 100, maxScore: 10,
        ratings: [{ level: "EXCELLENT", percentage: 100, description: "All requirements met" }] }],
    },
  };
}

function setup(multiple: boolean, populated = false) {
  const brief: AssignmentBrief = { templateId: 1, versionId: 2, version: "v1.0", category: "Web Application",
    publishedAt: "2026-11-09T00:00:00", master: { ...node, rolePolicy: { ...node.rolePolicy, allowMultiRole: multiple },
      milestones: populated ? [milestone("Master integration", "Integration contract")] : [],
      modules: [{ ...node, templateId: 3, code: "AUTH", name: "Module Auth", modules: [], backlogItems: [],
        milestones: populated ? [milestone("Auth delivery", "Authentication requirements")] : [],
        rolePolicy: { ...node.rolePolicy, allowMultiRole: !multiple } }],
    },
  };
  vi.mocked(projectAssignmentApi.brief).mockResolvedValue(brief);
  const onSelect = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MasterBriefDialog classId={7} sessionId={11} template={template}
    selectedId={null} onClose={vi.fn()} onSelect={onSelect} onVersionChanged={vi.fn()} /></QueryClientProvider>);
  return { onSelect };
}

describe("Assignment published brief", () => {
  it.each([true, false])("shows the actual multi-role policy for Master and module (%s)", async multiple => {
    setup(multiple);
    const master = await screen.findByRole("group", { name: "Quy định vai trò của Demo Master" });
    const module = screen.getByRole("group", { name: "Quy định vai trò của Module Auth" });
    expect(within(master).getByText(multiple ? "Cho phép kiêm nhiệm" : "Không cho phép kiêm nhiệm")).toBeVisible();
    expect(within(module).getByText(multiple ? "Không cho phép kiêm nhiệm" : "Cho phép kiêm nhiệm")).toBeVisible();
    expect(screen.queryByText(/2147483647/)).not.toBeInTheDocument();
    expect(within(master).getByText("Đúng 1 người")).toBeVisible();
    expect(within(master).getByText("Tối thiểu 1 người")).toBeVisible();
    expect(within(master).getByText("2–4 người")).toBeVisible();
    expect(within(master).getByText("Không bắt buộc")).toBeVisible();
  });

  it("keeps the published brief tabs, suggested backlog and template selection available", async () => {
    const { onSelect } = setup(true);
    await screen.findByRole("group", { name: "Quy định vai trò của Demo Master" });
    await userEvent.click(screen.getByText("Backlog gợi ý"));
    expect(screen.getByText("Sample backlog")).toBeVisible();
    await userEvent.click(screen.getByRole("tab", { name: /Milestone/ }));
    expect(screen.getByText("Đề bài chưa có milestone.")).toBeVisible();
    await userEvent.click(screen.getByRole("tab", { name: /Rubric/ }));
    expect(screen.getByText("Các milestone của đề bài chưa gắn rubric chấm điểm.")).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Chọn đề bài này" }));
    expect(onSelect).toHaveBeenCalledWith(template);
  });

  it("opens the rubric for the chosen module milestone and switches between published criteria", async () => {
    setup(true, true);
    await screen.findByRole("group", { name: "Quy định vai trò của Demo Master" });
    await userEvent.click(screen.getByRole("tab", { name: /Milestone/ }));
    const module = screen.getByRole("region", { name: "Milestone của Module Auth" });
    expect(within(module).getByText("Hạn: 2 tuần sau khi công bố")).toBeVisible();
    expect(within(module).getByText("Working implementation")).toBeVisible();
    await userEvent.click(within(module).getByRole("button", { name: /Xem rubric/ }));
    expect(screen.getByRole("tab", { name: /Rubric/ })).toHaveAttribute("aria-selected", "true");
    const rubric = screen.getByRole("region", { name: "Rubric của Auth delivery" });
    expect(within(rubric).getByText("Authentication requirements")).toBeVisible();
    expect(within(rubric).getByText("Xuất sắc")).toBeVisible();
    expect(screen.queryByText("Integration contract")).not.toBeInTheDocument();
    await userEvent.click(within(screen.getByRole("navigation", { name: "Milestone có rubric" }))
      .getByRole("button", { name: /Master integration/ }));
    expect(screen.getByText("Integration contract")).toBeVisible();
    expect(screen.queryByText("Authentication requirements")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /Tổng quan/ }));
    expect(screen.getByRole("group", { name: "Quy định vai trò của Demo Master" })).toBeVisible();
  });
});
