import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { workspaceGitApi, type GitDeveloperActivityRow, type GitProjectDevelopmentReport } from "@/api/features/workspace-git.api";
import { GitActivityUrlState } from "./git-activity-url-state";
import { GitDevelopmentReportWorkspacePanel } from "./GitDevelopmentReportWorkspacePanel";
import { orderDevelopers } from "./developer-activity";
import { DeveloperActivityTable } from "./DeveloperActivityTable";

vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ user: { email: "test@example.test" }, activeRole: "ADMIN", hasPermission: () => true }) }));
vi.mock("./GitReportCharts", () => ({ CommitTrendChart: () => null, DeveloperCommitsChart: () => null, DonutChart: () => null, TraceabilityChart: () => null }));
vi.mock("@/api/features/workspace-git.api", () => ({ workspaceGitApi: {
  reportOptions: vi.fn(), projectDevelopmentReport: vi.fn(), sprintDevelopmentReport: vi.fn(),
  exportProjectDevelopmentReport: vi.fn(), exportSprintDevelopmentReport: vi.fn(),
} }));

const rows: GitDeveloperActivityRow[] = Array.from({ length: 12 }, (_, index) => ({
  developerId: index + 1, contributorId: null, name: index === 11 ? "Most violations" : `Developer ${index + 1}`,
  login: null, unmapped: false, noActivity: false, commits: 20 - index, mergeCommits: 0,
  pullRequests: 0, mergedPullRequests: 0, activeDays: 1, lastActiveAt: null, violatingCommits: index === 11 ? 8 : 1,
}));
const report: GitProjectDevelopmentReport = {
  rootProjectId: 10, projectId: 10, projectName: "Test project", repositoryName: "owner/repo", repositoryUrl: null,
  repositoryConfigured: true, mockData: false, totalTasks: 0, todoTasks: 0, inProgressTasks: 0, reviewTasks: 0, doneTasks: 0,
  gitActivity: { totalCommits: 174, mergeCommits: 0, totalPullRequests: 0, mergedPullRequests: 0, openPullRequests: 0, closedWithoutMergePullRequests: 0 },
  taskTraceability: { tasksWithCommits: 0, tasksWithPullRequests: 0, tasksWithoutGitActivity: 0, unmappedCommits: 0, unmappedPullRequests: 0 },
  developerActivity: rows, activityTrend: [],
};
function Location() { return <output data-testid="report-location">{useLocation().search}</output>; }

it("ranks all developers before pagination, resets page and exports with the same choice", async () => {
  vi.mocked(workspaceGitApi.reportOptions).mockResolvedValue({ projects: [{ id: 10, name: "Test project" }], sprints: [], developers: [], contributors: [] });
  vi.mocked(workspaceGitApi.projectDevelopmentReport).mockResolvedValue(report);
  vi.mocked(workspaceGitApi.exportProjectDevelopmentReport).mockReturnValue(new Promise(() => {}));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/?gitReportDeveloperPage=1"]}>
    <GitActivityUrlState><GitDevelopmentReportWorkspacePanel workspaceId={3} initialProjectId={10} onOpenUnmapped={vi.fn()} /></GitActivityUrlState>
    <Location />
  </MemoryRouter></QueryClientProvider>);
  await userEvent.click(await screen.findByRole("combobox", { name: "Sort report developers" }));
  await userEvent.click(screen.getByRole("option", { name: "Most violating commits" }));
  await waitFor(() => expect(within(screen.getByRole("table")).getAllByRole("row")[1]).toHaveTextContent("Most violations"));
  const params = new URLSearchParams(screen.getByTestId("report-location").textContent || "");
  expect(params.get("gitReportDeveloperSort")).toBe("VIOLATING_COMMITS");
  expect(Number(params.get("gitReportDeveloperPage") || "0")).toBe(0);
  expect(screen.getByRole("columnheader", { name: "Violating commits" })).toHaveAttribute("aria-sort", "descending");
  await userEvent.click(screen.getByRole("button", { name: "Export Excel" }));
  expect(workspaceGitApi.exportProjectDevelopmentReport).toHaveBeenCalledWith(3, expect.objectContaining({
    developerSort: "VIOLATING_COMMITS", format: "EXCEL",
  }));
});

it("does not mutate API rows and resolves equal violation counts by existing commit order", () => {
  const sorted = orderDevelopers(rows, "VIOLATING_COMMITS");
  expect(sorted[0].name).toBe("Most violations");
  expect(sorted[1].name).toBe("Developer 1");
  expect(rows[0].name).toBe("Developer 1");
  expect(orderDevelopers(rows, "TOTAL_COMMITS")).toBe(rows);
});

it("shows the server pass rate in green, violations in red and pending outcomes as unknown", () => {
  const developers: GitDeveloperActivityRow[] = [
    { ...rows[0], passedCommits: 2, evaluatedCommits: 3, violatingCommits: 1, commitPassRate: 66.67 },
    { ...rows[1], passedCommits: 0, evaluatedCommits: 0, violatingCommits: 0, commitPassRate: null },
  ];
  const view = render(<DeveloperActivityTable rows={developers} showViolations />);
  const bodyRows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
  const rate = within(bodyRows[0]).getByRole("cell", { name: "66.67%" });
  expect(rate).toHaveClass("text-emerald-600");
  expect(rate).toHaveAttribute("title", expect.stringContaining("2 passed / 3 evaluated commits"));
  expect(within(bodyRows[0]).getAllByRole("cell")[4]).toHaveClass("text-rose-600");
  expect(within(bodyRows[1]).getAllByRole("cell")[5]).toHaveTextContent("—");
  view.rerender(<DeveloperActivityTable rows={developers} />);
  expect(screen.queryByRole("columnheader", { name: "Commit pass rate" })).not.toBeInTheDocument();
  expect(screen.queryByRole("columnheader", { name: "Violating commits" })).not.toBeInTheDocument();
});
