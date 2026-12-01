import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ProjectTemplateDTO, TemplateTeamConstraintsPayload } from "@/types/features/project-template";
import { TemplateTeamConstraintsForm } from "./TemplateTeamConstraintsForm";

const template: ProjectTemplateDTO = {
  id: 1, code: "DEMO", name: "Demo", description: "Template", category: "Web", level: "BEGINNER",
  estimatedDurationWeeks: 4, templateVersion: 1, status: "DRAFT", lockVersion: 0, teamConstraints: null,
  createdAt: "2026-12-01", updatedAt: "2026-12-01", editable: true, readOnly: false,
};

function setup(value = template) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false }, queries: { retry: false } } });
  const save = vi.fn(async (payload: TemplateTeamConstraintsPayload) => ({
    ...value, teamConstraints: payload, lockVersion: value.lockVersion + 1,
  }));
  const onSaved = vi.fn();
  render(<QueryClientProvider client={client}>
    <TemplateTeamConstraintsForm template={value} editable onSaved={onSaved} save={save} />
  </QueryClientProvider>);
  return { save, onSaved };
}

describe("Template team constraint form", () => {
  it("locks PM at one and saves overlapping quotas when multi-role is enabled", async () => {
    const { save } = setup();
    expect(screen.getByRole("textbox", { name: /^PM/ })).toHaveValue("1");
    expect(screen.getByRole("textbox", { name: /^PM/ })).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox", { name: /Minimum members/ }), { target: { value: "3" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Maximum members/ }), { target: { value: "3" } });
    for (const [role, count] of [["BA", "1"], ["DEV", "2"], ["QA", "1"]]) {
      fireEvent.change(screen.getByRole("textbox", { name: new RegExp(`^${role}`) }), { target: { value: count } });
    }
    await userEvent.click(screen.getByRole("button", { name: "Save team rules" }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByText("Total minimum role quotas must not exceed maximum members")).toBeVisible();
    await userEvent.click(screen.getByRole("switch", { name: "Allow multiple roles per member" }));
    await userEvent.click(screen.getByRole("button", { name: "Save team rules" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({
      minMembers: 3, maxMembers: 3, roleQuotas: { pm: 1, ba: 1, dev: 2, qa: 1 }, allowMultiRole: true, lockVersion: 0,
    }));
  });

  it("lets the user explicitly save a legacy draft with exactly one PM", async () => {
    const legacy = { ...template, teamConstraints: {
      minMembers: 2, maxMembers: 4, roleQuotas: { pm: 2, ba: 0, dev: 1, qa: 0 }, allowMultiRole: true,
    } };
    const { save } = setup(legacy);
    expect(screen.getByRole("textbox", { name: /^PM/ })).toHaveValue("1");
    expect(screen.getByRole("button", { name: "Save team rules" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Save team rules" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ roleQuotas: { pm: 1, ba: 0, dev: 1, qa: 0 } })));
    expect(legacy.teamConstraints.roleQuotas.pm).toBe(2);
  });

  it("keeps a published legacy template read-only without pretending it was rewritten", () => {
    setup({ ...template, status: "ACTIVE", teamConstraints: {
      minMembers: 2, maxMembers: 4, roleQuotas: { pm: 2, ba: 0, dev: 1, qa: 0 }, allowMultiRole: true,
    } });
    expect(screen.getByRole("textbox", { name: /^PM/ })).toHaveValue("2");
    expect(screen.getByRole("textbox", { name: /^PM/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save team rules" })).not.toBeInTheDocument();
    expect(screen.getByText("Saved role quotas. New assignments require exactly 1 PM.")).toBeVisible();
  });
});
