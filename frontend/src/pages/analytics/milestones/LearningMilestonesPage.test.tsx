import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LearningMilestonesReportPage from "./index";
import { mockLearningMilestonesData } from "./mockData";
import * as analyticsMapper from "../api/analytics-mapper";

vi.mock("@/components/layout/MainLayout", () => ({
  MainLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 500, height: 250 }}>{children}</div>
    ),
  };
});

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/analytics/milestones"]}>
        <LearningMilestonesReportPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("LearningMilestonesReportPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders header, 3 analytics tabs, personal bests, showcase, timeline, and monthly summary from API", async () => {
    const user = userEvent.setup();
    vi.spyOn(analyticsMapper, "getRealLearningMilestonesData").mockResolvedValue(
      mockLearningMilestonesData,
    );

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Learning Milestones & Achievements" }),
    ).toBeInTheDocument();

    expect(await screen.findByText("Longest Learning Streak")).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Learning Performance" })).toHaveAttribute(
      "href",
      "/analytics/learning-performance",
    );
    expect(screen.getByRole("link", { name: "Goals & Habits" })).toHaveAttribute(
      "href",
      "/analytics/goals-habits",
    );
    expect(screen.getByRole("link", { name: "Milestones" })).toHaveAttribute(
      "href",
      "/analytics/milestones",
    );

    // Block 1: Personal Bests
    expect(screen.getByText("14 Days")).toBeInTheDocument();
    expect(screen.getByText("5h 40m")).toBeInTheDocument();
    expect(screen.getByText("18 Lessons")).toBeInTheDocument();
    expect(screen.getByText("98 / 100")).toBeInTheDocument();

    // Block 2: Milestone Showcase & filters
    expect(screen.getByText("6 / 8 Unlocked")).toBeInTheDocument();
    expect(screen.getByText("82 / 100 hrs")).toBeInTheDocument();
    expect(screen.getByText("82%")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "In Progress" }));
    expect(screen.getByText("100 Hours Studied")).toBeInTheDocument();
    expect(screen.getByText("30-Day Learning Streak")).toBeInTheDocument();
    expect(screen.queryByText("First Course Enrolled")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Unlocked" }));
    expect(screen.queryByText("100 Hours Studied")).not.toBeInTheDocument();
    expect(screen.getAllByText("First Course Enrolled").length).toBeGreaterThan(0);

    // Block 3: Achievement Timeline expand/collapse
    expect(screen.getByRole("button", { name: /View All History \(6\)/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /View All History \(6\)/i }));
    expect(screen.getByRole("button", { name: /Show Less/i })).toBeInTheDocument();

    // Block 4: Monthly Summary highlight
    expect(screen.getByText(/Most productive month:/i)).toBeInTheDocument();
    expect(screen.getByText("October 2026")).toBeInTheDocument();
    expect(screen.getByText("3 milestones unlocked")).toBeInTheDocument();
  });

  it("shows error state and retries fetching milestones data", async () => {
    const user = userEvent.setup();
    const spy = vi
      .spyOn(analyticsMapper, "getRealLearningMilestonesData")
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce(mockLearningMilestonesData);

    renderPage();

    expect(
      await screen.findByText("Could not load Learning Milestones data"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Retry/i }));
    expect(await screen.findByText("Longest Learning Streak")).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
