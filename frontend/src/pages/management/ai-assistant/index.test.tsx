import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { projectTemplateApi } from "@/api/features/project-template.api";
import { aiAssistantApi } from "@/api/features/ai-assistant.api";
import type { ProjectTemplateOptions } from "@/types/features/project-template";
import AiAssistantPage from "./index";

vi.mock("@/api/features/project-template.api", () => ({ projectTemplateApi: { getOptions: vi.fn() } }));
vi.mock("@/api/features/ai-assistant.api", () => ({ aiAssistantApi: { generateTemplate: vi.fn() } }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ user: { email: "test@example.test" }, activeRole: "ADMIN" }) }));
vi.mock("@/components/layout/MainLayout", () => ({ MainLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));

const options: ProjectTemplateOptions = {
  tenantId: 1, tenantName: "Test", categories: ["Web Application", "Mobile Application", "Data Analytics", "Capstone", "Cross-functional"], levels: [],
  canCreate: true, canUpdate: true, canActivate: true, canArchive: true,
};
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><AiAssistantPage /></MemoryRouter></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(projectTemplateApi.getOptions).mockResolvedValue(options);
});

describe("AI template category selection", () => {
  it("loads the manual template categories and sends the selected category as projectType", async () => {
    vi.mocked(aiAssistantApi.generateTemplate).mockRejectedValue(new Error("Test AI response"));
    setup();
    const category = screen.getByRole("combobox", { name: /Project type/ });
    await waitFor(() => expect(category).toBeEnabled());
    expect(screen.queryByRole("textbox", { name: /Project type/ })).not.toBeInTheDocument();
    await userEvent.click(category);
    expect(screen.getAllByRole("option")).toHaveLength(options.categories.length);
    expect(screen.getByRole("option", { name: "Mobile Application" })).toBeVisible();
    expect(screen.queryByRole("option", { name: "Healthcare" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("option", { name: "Web Application" }));
    fireEvent.change(screen.getByRole("textbox", { name: /Project title/ }), { target: { value: "Campus" } });
    fireEvent.change(screen.getByRole("textbox", { name: /Project description/ }), { target: { value: "Campus events" } });
    await userEvent.click(screen.getByRole("button", { name: "Generate project template" }));
    await waitFor(() => expect(vi.mocked(aiAssistantApi.generateTemplate).mock.calls[0]?.[0]).toEqual({
      projectTitle: "Campus", projectDescription: "Campus events", projectType: "Web Application", additionalRequirements: undefined,
    }));
  });

  it("disables category selection and generation while options are loading", () => {
    vi.mocked(projectTemplateApi.getOptions).mockReturnValue(new Promise(() => {}));
    setup();
    expect(screen.getByRole("combobox", { name: /Project type/ })).toBeDisabled();
    expect(screen.getByText("Loading categories...")).toBeVisible();
    expect(screen.getByRole("button", { name: "Generate project template" })).toBeDisabled();
  });

  it("shows a retryable category error without losing the project brief", async () => {
    vi.mocked(projectTemplateApi.getOptions).mockRejectedValueOnce(new Error("Options unavailable"));
    setup();
    fireEvent.change(screen.getByRole("textbox", { name: /Project title/ }), { target: { value: "Keep my title" } });
    expect(await screen.findByText("Could not load domains / categories.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Generate project template" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByRole("combobox", { name: /Project type/ })).toBeEnabled());
    expect(screen.getByRole("textbox", { name: /Project title/ })).toHaveValue("Keep my title");
  });

  it("shows an empty state and prevents generation when no categories are available", async () => {
    vi.mocked(projectTemplateApi.getOptions).mockResolvedValue({ ...options, categories: [] });
    setup();
    expect(await screen.findByText("No domains / categories are available.")).toBeVisible();
    expect(screen.getByRole("combobox", { name: /Project type/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Generate project template" })).toBeDisabled();
    expect(screen.queryByRole("textbox", { name: /Project type/ })).not.toBeInTheDocument();
    expect(aiAssistantApi.generateTemplate).not.toHaveBeenCalled();
  });
});
