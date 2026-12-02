import { templateCategoryApi } from "@/api/features/project-template-category.api";
import type { TemplateCategory } from "@/types/features/project-template-category";
import type { PageResponse } from "@/types/common/pageable";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import CategoryPage from ".";

const auth = vi.hoisted(() => ({ role: "ADMIN", allowed: true }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ user: { email: "category-ui@example.test" },
  activeRole: auth.role, hasPermission: () => auth.allowed,
  hasAnyPermission: () => auth.allowed, hasAllPermissions: () => auth.allowed }) }));
vi.mock("@/components/layout/MainLayout", () => ({ MainLayout: ({ children }: { children: ReactNode }) => <main>{children}</main> }));
vi.mock("@/api/features/project-template-category.api", () => ({ templateCategoryApi: {
  getPage: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(),
} }));

let rows: TemplateCategory[];
const unused = (name: string): TemplateCategory => ({ name, source: "TENANT", templateCount: 0, canEdit: true, canDelete: true });
beforeEach(() => {
  vi.clearAllMocks(); auth.role = "ADMIN"; auth.allowed = true;
  rows = [unused("Games"), { ...unused("Used category"), templateCount: 2, canEdit: false, canDelete: false },
    { ...unused("Web Application"), source: "SHARED", canEdit: false, canDelete: false }];
  vi.mocked(templateCategoryApi.getPage).mockImplementation(async (page, search, filter) => {
    const result = rows.filter(row => (!search || row.name.toLowerCase().includes(search.toLowerCase())) && (!filter?.source || row.source === filter.source));
    const size = page.size ?? 10, number = page.page ?? 0;
    return { content: result.slice(number * size, (number + 1) * size), totalElements: result.length,
      totalPages: Math.ceil(result.length / size), size, page: number } as PageResponse<TemplateCategory>;
  });
  vi.mocked(templateCategoryApi.create).mockImplementation(async ({ name }) => { const row = unused(name); rows = [...rows, row]; return row; });
  vi.mocked(templateCategoryApi.update).mockImplementation(async (name, payload) => { rows = rows.map(row => row.name === name ? { ...row, name: payload.name } : row); return unused(payload.name); });
  vi.mocked(templateCategoryApi.delete).mockImplementation(async name => { rows = rows.filter(row => row.name !== name); });
});

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter><CategoryPage /></MemoryRouter></QueryClientProvider>);
  return client;
}

it("shows category usage and protects shared and used categories without a Source column", async () => {
  setup();
  expect(await screen.findByRole("button", { name: "Edit category Games" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Delete category Used category" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Edit category Web Application" })).toBeDisabled();
  expect(screen.queryByRole("columnheader", { name: "Source" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Source" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Filters" })).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Templates" })).toHaveAttribute("href", "/project-templates");
});

it("creates a tenant category and invalidates the catalog shared by manual and AI forms", async () => {
  const client = setup();
  const catalogKey = ["project-templates", "category-ui@example.test", "ADMIN", "options"];
  client.setQueryData(catalogKey, { categories: ["Web Application"] });
  await userEvent.click(screen.getByRole("button", { name: "Add category" }));
  await userEvent.type(screen.getByLabelText(/Category name/), "  Games / AR & VR  ");
  await userEvent.click(screen.getByRole("button", { name: "Save category" }));
  expect(await screen.findByRole("button", { name: "Edit category Games / AR & VR" })).toBeEnabled();
  expect(templateCategoryApi.create).toHaveBeenCalledWith({ name: "Games / AR & VR" });
  expect(client.getQueryState(catalogKey)?.isInvalidated).toBe(true);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("renames and deletes an unused category through a confirmation dialog", async () => {
  setup();
  await userEvent.click(await screen.findByRole("button", { name: "Edit category Games" }));
  await userEvent.clear(screen.getByLabelText(/Category name/));
  await userEvent.type(screen.getByLabelText(/Category name/), "Game Development");
  await userEvent.click(screen.getByRole("button", { name: "Save category" }));
  await userEvent.click(await screen.findByRole("button", { name: "Delete category Game Development" }));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText("Game Development")).toBeVisible();
  await userEvent.click(within(dialog).getByRole("button", { name: "Delete category" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(templateCategoryApi.update).toHaveBeenCalledWith("Games", { name: "Game Development" });
  expect(templateCategoryApi.delete).toHaveBeenCalledWith("Game Development");
  expect(screen.queryByRole("button", { name: "Edit category Game Development" })).not.toBeInTheDocument();
});

it("keeps the form and entered name when the server rejects a duplicate", async () => {
  vi.mocked(templateCategoryApi.create).mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { message: "Category already exists", errors: { name: ["Duplicate"] } } } });
  setup();
  await userEvent.click(screen.getByRole("button", { name: "Add category" }));
  await userEvent.type(screen.getByLabelText(/Category name/), "Games");
  await userEvent.click(screen.getByRole("button", { name: "Save category" }));
  expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Category already exists");
  expect(screen.getByLabelText(/Category name/)).toHaveValue("Games");
});

it("sends search, sort and pagination to the category API", async () => {
  rows = Array.from({ length: 25 }, (_, index) => unused(`Category ${index}`));
  setup();
  await userEvent.click(await screen.findByRole("button", { name: "Next page" }));
  await waitFor(() => expect(templateCategoryApi.getPage).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }), "", expect.anything()));
  await userEvent.type(screen.getByRole("textbox", { name: "Search" }), "Category 24");
  expect(await screen.findByRole("button", { name: "Edit category Category 24" })).toBeVisible();
  await waitFor(() => expect(templateCategoryApi.getPage).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0 }), "Category 24", expect.anything()));
  await userEvent.click(screen.getByRole("columnheader", { name: /Category name/ }));
  await waitFor(() => expect(templateCategoryApi.getPage).toHaveBeenLastCalledWith(expect.objectContaining({ sort: ["name,asc"] }), "Category 24", expect.anything()));
});

it("shows an API error with retry and a useful empty search result", async () => {
  vi.mocked(templateCategoryApi.getPage).mockRejectedValueOnce({ isAxiosError: true, response: { status: 403, data: { message: "Outside tenant scope" } } });
  setup();
  expect(await screen.findByRole("alert")).toHaveTextContent("Outside tenant scope");
  await userEvent.click(screen.getByRole("button", { name: "Try again" }));
  await screen.findByRole("button", { name: "Edit category Games" });
  await userEvent.type(screen.getByRole("textbox", { name: "Search" }), "No such category");
  expect(await screen.findByText("No categories found")).toBeVisible();
});

it("does not request categories or expose mutations for a Student", () => {
  auth.role = "STUDENT";
  setup();
  expect(screen.getByRole("alert")).toHaveTextContent("Access denied");
  expect(screen.queryByRole("button", { name: "Add category" })).not.toBeInTheDocument();
  expect(templateCategoryApi.getPage).not.toHaveBeenCalled();
});
