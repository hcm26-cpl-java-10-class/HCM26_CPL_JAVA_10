import { screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { fakeHttp } from "@/test/fake-http";
import { renderAt } from "@/test/render";
import type { TrainingProgramItem } from "@/types/features/content";
import { ProgramDetailView } from "./ProgramDetailView";

vi.mock("@/api/axios", () => import("@/test/mocks").then((m) => m.axiosModule()));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: ReactNode }) => (
    <div data-testid="recharts-container">{children}</div>
  ),
  PieChart: ({ children }: { children: ReactNode }) => <div data-testid="pie-chart">{children}</div>,
  Pie: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Cell: () => <div />,
  Tooltip: () => <div />,
}));

vi.mock("./ProgramClassesPanel", () => ({
  ProgramClassesPanel: () => <div data-testid="program-classes-panel" />,
}));

vi.mock("./ProgramVersionsPanel", () => ({
  ProgramVersionsPanel: () => <div data-testid="program-versions-panel" />,
}));

beforeEach(() => {
  fakeHttp.reset();
  fakeHttp.on("get", /.*/, []);
});

it("displays exact syllabus totalSessions instead of dividing durationHours by 4", () => {
  const program: TrainingProgramItem = {
    id: 10,
    code: "JAVA_FS",
    name: "Java Fullstack",
    version: "1.0",
    region: "HCM",
    technicalGroup: "Java",
    status: "ACTIVE",
    isActive: true,
    totalDurationHours: 112,
    subjects: [
      {
        subjectId: 1,
        code: "JAVA_CORE",
        name: "Java Core & OOP Fundamentals",
        version: "1.0",
        durationHours: 40,
        totalSessions: 13,
        orderIndex: 1,
      },
      {
        subjectId: 2,
        code: "LEGACY_JAVA_7",
        name: "Legacy Java 7",
        version: "1.0",
        durationHours: 40,
        totalSessions: 0,
        orderIndex: 2,
      },
      {
        subjectId: 3,
        code: "UNCONFIGURED_TOPIC",
        name: "Unconfigured Topic",
        version: "1.0",
        durationHours: 32,
        orderIndex: 3,
      },
    ],
  };

  renderAt(
    <ProgramDetailView program={program} onBack={vi.fn()} onEdit={vi.fn()} />,
    { route: "/programs" }
  );

  expect(screen.getByText("Total Sessions")).toBeInTheDocument();
  expect(screen.queryByText("Total Section/Day")).not.toBeInTheDocument();

  const javaRow = screen.getByText("Java Core & OOP Fundamentals").closest("tr");
  expect(javaRow).not.toBeNull();
  expect(javaRow?.textContent).toContain("13");
  expect(javaRow?.textContent).toContain("40h");
  expect(javaRow?.textContent).not.toContain("10");

  const legacyRow = screen.getByText("Legacy Java 7").closest("tr");
  expect(legacyRow).not.toBeNull();
  expect(legacyRow?.textContent).toContain("0");
  expect(legacyRow?.textContent).toContain("40h");
  expect(legacyRow?.textContent).not.toContain("10");

  const unconfiguredRow = screen.getByText("Unconfigured Topic").closest("tr");
  expect(unconfiguredRow).not.toBeNull();
  expect(unconfiguredRow?.textContent).toContain("0");
  expect(unconfiguredRow?.textContent).toContain("32h");
  expect(unconfiguredRow?.textContent).not.toContain("8");
});
