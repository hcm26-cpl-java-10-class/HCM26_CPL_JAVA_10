import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { aiAssistantApi } from "@/api/features/ai-assistant.api";
import type { AiSuggestionDetail } from "@/types/features/ai-assistant";
import AiSuggestionDetailPage from "./AiSuggestionDetailPage";

vi.mock("@/api/features/ai-assistant.api", () => ({ aiAssistantApi: { getSuggestion: vi.fn(), updateSuggestion: vi.fn() } }));
vi.mock("@/components/layout/MainLayout", () => ({ MainLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));

it("locks PM at one in an AI review draft and only persists it on explicit save", async () => {
  const suggestion: AiSuggestionDetail = {
    suggestionId: 7, projectTitle: "Campus", projectType: "Web", projectDescription: "Campus events",
    additionalRequirements: null, status: "PENDING", model: null, createdAt: "2026-12-01", updatedAt: null,
    output: {
      projectTemplate: { code: "CAMPUS", name: "Campus", description: "Campus events", technologyStack: "Java",
        category: "Web", level: "BEGINNER", estimatedDurationWeeks: 4 },
      teamConstraints: { minMembers: 2, maxMembers: 3, roleQuotas: { pm: 2, ba: 0, dev: 1, qa: 0 }, allowMultiRole: true },
      milestones: [], modules: [], backlogItems: [], resources: [],
    },
  };
  vi.mocked(aiAssistantApi.getSuggestion).mockResolvedValue(suggestion);
  vi.mocked(aiAssistantApi.updateSuggestion).mockImplementation(async (_, output) => ({ ...suggestion, output, updatedAt: "2026-12-01T10:00:00" }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/suggestions/7"]}>
    <Routes><Route path="/suggestions/:id" element={<AiSuggestionDetailPage />} /></Routes>
  </MemoryRouter></QueryClientProvider>);
  await userEvent.click(await screen.findByRole("tab", { name: "Team constraints" }));
  expect(screen.getByRole("spinbutton", { name: "Project Manager quota" })).toHaveValue(1);
  expect(screen.getByRole("spinbutton", { name: "Project Manager quota" })).toBeDisabled();
  expect(aiAssistantApi.updateSuggestion).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(vi.mocked(aiAssistantApi.updateSuggestion).mock.calls[0]?.[1].teamConstraints?.roleQuotas?.pm).toBe(1));
  expect(suggestion.output.teamConstraints?.roleQuotas?.pm).toBe(2);
});
