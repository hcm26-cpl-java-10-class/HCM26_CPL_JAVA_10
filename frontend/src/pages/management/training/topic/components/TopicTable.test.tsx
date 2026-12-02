import { screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { renderAt } from "@/test/render";
import type { TopicItem } from "@/types/features/content";
import { TopicTable } from "./TopicTable";

it("renders exact session counts from topic.totalSessions without / 4 estimation", () => {
  const topics: TopicItem[] = [
    {
      id: 1,
      code: "JAVA_CORE",
      version: "1.0",
      name: "Java Core & OOP",
      technicalGroup: "Java",
      durationHours: 40,
      totalSessions: 13,
      isActive: true,
    },
    {
      id: 2,
      code: "LEGACY_JAVA_7",
      version: "1.0",
      name: "Legacy Java 7",
      technicalGroup: "Java",
      durationHours: 40,
      totalSessions: 0,
      isActive: true,
    },
  ];

  renderAt(
    <TopicTable
      topics={topics}
      loading={false}
      page={0}
      pageSize={10}
      totalPages={1}
      totalElements={2}
      onPageChange={vi.fn()}
      canCreate={true}
      canUpdate={true}
      canDelete={true}
      onOpenDetail={vi.fn()}
      onOpenOutlineEditor={vi.fn()}
      onOpenSyllabusImport={vi.fn()}
      onOpenEdit={vi.fn()}
      onOpenClone={vi.fn()}
      onToggleStatus={vi.fn()}
      onRequestDelete={vi.fn()}
    />,
    { route: "/subjects" }
  );

  expect(screen.getByRole("columnheader", { name: "Sessions" })).toBeInTheDocument();

  const javaRow = screen.getByText("JAVA_CORE").closest("tr") as HTMLTableRowElement;
  expect(within(javaRow).getByTitle("13 configured sessions")).toHaveTextContent("13");
  expect(within(javaRow).getByText("40h")).toBeInTheDocument();

  const legacyRow = screen.getByText("LEGACY_JAVA_7").closest("tr") as HTMLTableRowElement;
  expect(within(legacyRow).getByTitle("No schedule matrix configured yet")).toHaveTextContent("0");
  expect(within(legacyRow).getByText("40h")).toBeInTheDocument();
});
