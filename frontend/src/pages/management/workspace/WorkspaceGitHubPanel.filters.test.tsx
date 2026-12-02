import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { workspaceGitApi } from "@/api/features/workspace-git.api";
import { WorkspaceGitHubPanel } from "./WorkspaceGitHubPanel";

vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({
  user: { email: "test@example.test" }, activeRole: "ADMIN", hasPermission: () => true,
}) }));
vi.mock("@/pages/management/git-integration/useGitIntegration", () => ({
  useProjectRepository: () => ({ data: { repository: null, previousRepositories: [] }, isPending: false }),
  useRepositoryActivity: () => ({ data: undefined }), useGitHubAccounts: () => ({ data: undefined }),
  syncInProgress: () => false,
}));
vi.mock("@/pages/management/git-integration/components/ProjectRepositoryCard", () => ({ ProjectRepositoryCard: () => null }));
vi.mock("./GitCommitDetailSheet", () => ({ GitCommitDetailSheet: () => null }));
vi.mock("@/api/features/workspace-git.api", () => ({ workspaceGitApi: {
  unmappedActivities: vi.fn(), developmentRules: vi.fn(), activityFilters: vi.fn(), complianceReport: vi.fn(),
} }));

const page = { content: [], totalElements: 60, totalPages: 3, number: 2, size: 20, first: false, last: true };
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(workspaceGitApi.unmappedActivities).mockResolvedValue({ activities: page, canManage: true });
  vi.mocked(workspaceGitApi.developmentRules).mockResolvedValue([
    { type: "TASK_ID", enabled: true, canManage: false },
  ] as Awaited<ReturnType<typeof workspaceGitApi.developmentRules>>);
  vi.mocked(workspaceGitApi.activityFilters).mockResolvedValue({ projects: [], developers: [], contributors: [] });
  vi.mocked(workspaceGitApi.complianceReport).mockResolvedValue({
    evaluatedCommits: 0, byRule: {
      TASK_ID: { evaluated: 0, passed: 0, failed: 0, missing: 0, invalid: 0, outsideProject: 0 },
      CONVENTIONAL_COMMIT: { evaluated: 0, passed: 0, failed: 0, missing: 0, invalid: 0, outsideProject: 0 },
    }, results: page, violationCount: 0,
  } as Awaited<ReturnType<typeof workspaceGitApi.complianceReport>>);
});

function Location() {
  return <output data-testid="location">{useLocation().search}</output>;
}

it.each(["compliance", "unmapped"] as const)("keeps %s custom dates and resets its page in the same URL change", async view => {
  const pageKey = view === "compliance" ? "gitCompliancePage" : "gitUnmappedPage";
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[
    `/?tab=github&view=${view}&range=30d&${pageKey}=2&project=10`,
  ]}>
    <WorkspaceGitHubPanel workspaceId={3} projectId={10} assignedProjectIds={[10]} />
    <Location />
  </MemoryRouter></QueryClientProvider>);
  await userEvent.click(await screen.findByRole("button", { name: "Custom" }));
  fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-11-19" } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-11-20" } });
  await userEvent.click(screen.getByRole("button", { name: "Apply" }));
  await waitFor(() => {
    const params = new URLSearchParams(screen.getByTestId("location").textContent || "");
    expect(params.get("range")).toBe("custom");
    expect(params.get("since")).toBe("2026-11-19");
    expect(params.get("until")).toBe("2026-11-20");
    expect(Number(params.get(pageKey) || "0")).toBe(0);
    expect(params.get("project")).toBe("10");
  });
  const api = view === "compliance" ? workspaceGitApi.complianceReport : workspaceGitApi.unmappedActivities;
  await waitFor(() => expect(vi.mocked(api).mock.calls.some(call =>
    call[1].from === "2026-11-19" && call[1].to === "2026-11-20" && call[1].page === 0)).toBe(true));
  await userEvent.click(screen.getByRole("button", { name: "7 days" }));
  await waitFor(() => expect(new URLSearchParams(screen.getByTestId("location").textContent || "").get("range")).toBe("7d"));
  await userEvent.click(screen.getByRole("button", { name: "All time" }));
  await waitFor(() => {
    const params = new URLSearchParams(screen.getByTestId("location").textContent || "");
    expect(params.get("range")).toBe("all");
    expect(params.has("since")).toBe(false);
    expect(params.has("until")).toBe(false);
  });
});

it("keeps the compliance violation order in the URL and sends it with page zero", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[
    "/?tab=github&view=compliance&range=all&gitCompliancePage=2",
  ]}>
    <WorkspaceGitHubPanel workspaceId={3} projectId={10} assignedProjectIds={[10]} /><Location />
  </MemoryRouter></QueryClientProvider>);
  await userEvent.click(await screen.findByRole("combobox", { name: "Sort compliance results" }));
  await userEvent.click(screen.getByRole("option", { name: "Most violating commits" }));
  await waitFor(() => expect(vi.mocked(workspaceGitApi.complianceReport).mock.calls.some(call =>
    call[1].sort === "VIOLATING_COMMITS" && call[1].page === 0)).toBe(true));
  const params = new URLSearchParams(screen.getByTestId("location").textContent || "");
  expect(params.get("gitComplianceSort")).toBe("VIOLATING_COMMITS");
  expect(Number(params.get("gitCompliancePage") || "0")).toBe(0);
});
