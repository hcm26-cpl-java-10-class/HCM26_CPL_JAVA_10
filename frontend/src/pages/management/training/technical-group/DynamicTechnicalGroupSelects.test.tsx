import { screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { fakeHttp } from "@/test/fake-http";
import { renderAt } from "@/test/render";
import { TopicFormDialog } from "../topic/components/TopicFormDialog";
import { TopicToolbar } from "../topic/components/TopicToolbar";
import { ProgramBuilder } from "../program/components/ProgramBuilder";

vi.mock("@/api/axios", () => import("@/test/mocks").then((m) => m.axiosModule()));

beforeEach(() => {
  fakeHttp.reset();
  fakeHttp.on("get", "/technical-groups/active", [
    { id: 1, code: "JAVA", name: "Java", displayOrder: 1, isActive: true },
    { id: 99, code: "RUST", name: "Rust Systems", displayOrder: 2, isActive: true },
  ]);
  fakeHttp.on("get", "/topics/active", [
    {
      id: 10,
      code: "JAVA_CORE",
      version: "1.0",
      name: "Java Core",
      technicalGroup: "Java",
      durationHours: 40,
      totalSessions: 13,
      isActive: true,
    },
  ]);
});

it("loads active technical groups dynamically in TopicFormDialog", async () => {
  const { user } = renderAt(
    <TopicFormDialog open={true} onOpenChange={vi.fn()} editingTopic={null} />,
    { route: "/subjects" }
  );

  const comboboxes = await screen.findAllByRole("combobox");
  await user.click(comboboxes[0]);

  expect(await screen.findByRole("option", { name: "Rust Systems" })).toBeInTheDocument();
  expect(fakeHttp.callsTo("get", "/technical-groups/active").length).toBeGreaterThan(0);
});

it("loads active technical groups dynamically in TopicToolbar filter", async () => {
  const { user } = renderAt(
    <TopicToolbar
      totalElements={1}
      search=""
      onSearchChange={vi.fn()}
      technicalGroup="ALL"
      onTechnicalGroupChange={vi.fn()}
      statusFilter="ALL"
      onStatusFilterChange={vi.fn()}
      showFilterPanel={true}
      onToggleFilterPanel={vi.fn()}
      onResetFilters={vi.fn()}
      canCreate={true}
      onOpenImport={vi.fn()}
      onOpenExport={vi.fn()}
      onOpenCreate={vi.fn()}
    />,
    { route: "/subjects" }
  );

  const comboboxes = await screen.findAllByRole("combobox");
  await user.click(comboboxes[0]);

  expect(await screen.findByRole("option", { name: "Rust Systems" })).toBeInTheDocument();
});

it("loads active technical groups dynamically in ProgramBuilder", async () => {
  const { user } = renderAt(
    <ProgramBuilder initialProgram={null} onBack={vi.fn()} onSaved={vi.fn()} />,
    { route: "/programs" }
  );

  await screen.findByText(/JAVA_CORE/);
  const comboboxes = screen.getAllByRole("combobox");
  await user.click(comboboxes[0]);

  expect(await screen.findByRole("option", { name: "Rust Systems" })).toBeInTheDocument();
});
