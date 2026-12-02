import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { projectTemplateApi } from "@/api/features/project-template.api";
import type { ProjectTemplateDTO } from "@/types/features/project-template";
import { ProjectTemplateIdentity, ProjectTemplateParent } from "./ProjectTemplateIdentity";

const permissions = vi.hoisted(() => ({ canRead: true }));
vi.mock("@/api/features/project-template.api", () => ({ projectTemplateApi: { getById: vi.fn(), getHierarchy: vi.fn() } }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({
  user: { email: "template-ui@example.test" }, activeRole: "ADMIN", hasPermission: () => permissions.canRead,
}) }));

const base: ProjectTemplateDTO = {
  id: 10, code: "CATALOG", name: "Module Catalog", description: "Catalogue module", parentTemplateId: 1,
  category: "Web Application", level: "INTERMEDIATE", estimatedDurationWeeks: 4, templateVersion: 1, status: "ACTIVE",
  lockVersion: 1, teamConstraints: null, createdAt: "2026-11-01T00:00:00", updatedAt: "2026-11-01T00:00:00",
  editable: false, readOnly: false,
};
const firstParent = { ...base, id: 1, name: "First Master", code: "MASTER-ONE", parentTemplateId: null };
const secondParent = { ...firstParent, id: 2, name: "Second Master", code: "MASTER-TWO" };

beforeEach(() => {
  permissions.canRead = true; vi.clearAllMocks();
  vi.mocked(projectTemplateApi.getHierarchy).mockResolvedValue({ ...firstParent, versionId: null,
    modules: [{ ...base, parentTemplateId: 1, versionId: null, modules: [] }],
  });
});
function Location() { const location = useLocation(); return <output>{location.pathname + location.search}</output>; }
function setup(children: ReactNode, client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/project-templates"]}>
    {children}<Location />
  </MemoryRouter></QueryClientProvider>);
  return client;
}

it("distinguishes identically named modules by their real parent IDs, without needing a parent row on the page", async () => {
  vi.mocked(projectTemplateApi.getById).mockImplementation(async id => id === "1" ? firstParent : secondParent);
  setup(<><section aria-label="First module"><ProjectTemplateIdentity template={base} /></section>
    <section aria-label="Second module"><ProjectTemplateIdentity template={{ ...base, id: 11, parentTemplateId: 2 }} /></section></>);
  expect(await within(screen.getByRole("region", { name: "First module" })).findByRole("link", { name: "First Master (MASTER-ONE)" }))
    .toHaveAttribute("href", "/project-templates/1/detail?tab=modules");
  expect(await within(screen.getByRole("region", { name: "Second module" })).findByRole("link", { name: "Second Master (MASTER-TWO)" }))
    .toHaveAttribute("href", "/project-templates/2/detail?tab=modules");
  expect(projectTemplateApi.getById).toHaveBeenCalledTimes(2);
});

it("labels Master rows and opens their existing module structure without requesting a parent", async () => {
  setup(<ProjectTemplateIdentity template={firstParent} />);
  expect(screen.getByText("Master")).toBeVisible();
  await userEvent.click(await screen.findByRole("link", { name: "View module structure (1)" }));
  expect(screen.getByText("/project-templates/1/detail?tab=modules")).toBeVisible();
  expect(projectTemplateApi.getById).not.toHaveBeenCalled();
});

it("omits View module structure when the selected template has no child modules", async () => {
  vi.mocked(projectTemplateApi.getHierarchy).mockResolvedValue({ ...firstParent, versionId: null, modules: [] });
  setup(<ProjectTemplateIdentity template={firstParent} />);
  await waitFor(() => expect(screen.queryByText("Loading module structure…")).not.toBeInTheDocument());
  expect(projectTemplateApi.getHierarchy).toHaveBeenCalled();
  expect(screen.queryByRole("link", { name: /View module structure/ })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "First Master" })).toBeVisible();
});

it("uses the current parent relationship and existing module route even for a version row", async () => {
  setup(<ProjectTemplateIdentity template={{ ...firstParent, versionId: 22 }} />);
  expect(await screen.findByRole("link", { name: "View module structure (1)" }))
    .toHaveAttribute("href", "/project-templates/1/detail?tab=modules");
  expect(projectTemplateApi.getHierarchy).toHaveBeenCalledWith(1, undefined, expect.any(AbortSignal));
});

it("opens the parent without triggering the module row click, while the module name keeps its own route", async () => {
  vi.mocked(projectTemplateApi.getById).mockResolvedValue(firstParent);
  const rowClick = vi.fn();
  setup(<div onClick={rowClick}><ProjectTemplateIdentity template={base} /></div>);
  await userEvent.click(await screen.findByRole("link", { name: "First Master (MASTER-ONE)" }));
  expect(screen.getByText("/project-templates/1/detail?tab=modules")).toBeVisible();
  expect(rowClick).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole("link", { name: "Module Catalog" }));
  expect(screen.getByText("/project-templates/10/detail")).toBeVisible();
});

it("deduplicates parent reads for several modules of the same Master", async () => {
  vi.mocked(projectTemplateApi.getById).mockResolvedValue(firstParent);
  setup(<><ProjectTemplateParent parentId={1} /><ProjectTemplateParent parentId={1} /></>);
  await waitFor(() => expect(screen.getAllByRole("link", { name: "First Master (MASTER-ONE)" })).toHaveLength(2));
  expect(projectTemplateApi.getById).toHaveBeenCalledTimes(1);
});

it("keeps an explicit parent-ID fallback when the parent cannot be loaded", async () => {
  vi.mocked(projectTemplateApi.getById).mockRejectedValue(new Error("Parent unavailable"));
  setup(<ProjectTemplateIdentity template={base} />);
  expect(await screen.findByText("Parent details unavailable.")).toBeVisible();
  expect(screen.getByRole("link", { name: "Template #1" })).toHaveAttribute("href", "/project-templates/1/detail?tab=modules");
  expect(screen.getByRole("link", { name: "Module Catalog" })).toHaveAttribute("href", "/project-templates/10/detail");
});

it("does not fetch or display cached parent details after read permission is removed", () => {
  permissions.canRead = false;
  const client = new QueryClient();
  client.setQueryData(["project-templates", "template-ui@example.test", "ADMIN", "detail", "1"], firstParent);
  setup(<ProjectTemplateParent parentId={1} />, client);
  expect(screen.queryByText(/First Master/)).not.toBeInTheDocument();
  expect(screen.getByText("Parent details unavailable.")).toBeVisible();
  expect(projectTemplateApi.getById).not.toHaveBeenCalled();
});
