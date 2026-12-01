import { screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { fakeHttp, pageOf } from "@/test/fake-http";
import { grant, permissionsModule } from "@/test/mocks";
import { renderAt } from "@/test/render";
import type { TechnicalGroupItem } from "@/types/features/technical-group";
import TechnicalGroupManagementPage from "./TechnicalGroupManagementPage";

vi.mock("@/api/axios", () => import("@/test/mocks").then((m) => m.axiosModule()));
vi.mock("@/components/layout/MainLayout", () => import("@/test/mocks").then((m) => m.layoutModule()));
vi.mock("@/hooks/usePermissions", () => {
  const base = permissionsModule();
  return {
    usePermissions: () => {
      const api = base.usePermissions();
      return {
        ...api,
        canAccessResource: (resource: string, action: string) =>
          api.hasPermission(`${resource.toUpperCase()}_${action.toUpperCase()}`),
      };
    },
  };
});

const javaGroup: TechnicalGroupItem = {
  id: 1,
  code: "JAVA",
  name: "Java",
  description: "Enterprise Java & OOP",
  displayOrder: 1,
  isActive: true,
  topicCount: 3,
  programCount: 2,
};

const unusedGroup: TechnicalGroupItem = {
  id: 2,
  code: "RUST",
  name: "Rust",
  description: "Systems programming",
  displayOrder: 2,
  isActive: false,
  topicCount: 0,
  programCount: 0,
};

beforeEach(() => {
  fakeHttp.reset();
  grant(
    "TECHNICAL_GROUP_READ",
    "TECHNICAL_GROUP_CREATE",
    "TECHNICAL_GROUP_UPDATE",
    "TECHNICAL_GROUP_DELETE"
  );
  fakeHttp.on("get", "/technical-groups", pageOf([javaGroup, unusedGroup]));
});

it("lists technical groups, usage metrics, and creates a new technical group", async () => {
  fakeHttp.on("post", "/technical-groups", {
    id: 3,
    code: "GO",
    name: "Golang",
    description: "Go microservices",
    displayOrder: 3,
    isActive: true,
    topicCount: 0,
    programCount: 0,
  });

  const { user } = renderAt(<TechnicalGroupManagementPage />, { route: "/technical-groups" });

  const javaRow = (await screen.findByText("JAVA")).closest("tr");
  expect(javaRow).not.toBeNull();
  expect(javaRow?.textContent).toContain("3 topics");
  expect(javaRow?.textContent).toContain("2 programs");

  await user.click(screen.getByRole("button", { name: "Add Group" }));
  await screen.findByRole("dialog");

  await user.type(screen.getByPlaceholderText("e.g. JAVA"), "go");
  await user.type(screen.getByPlaceholderText("e.g. Java"), "Golang");
  await user.type(
    screen.getByPlaceholderText("Scope of technologies or training focus..."),
    "Go microservices"
  );
  await user.click(screen.getByRole("button", { name: "Create Group" }));

  await waitFor(() => expect(fakeHttp.callsTo("post", "/technical-groups")).toHaveLength(1));
  expect(fakeHttp.callsTo("post", "/technical-groups")[0].data).toMatchObject({
    code: "GO",
    name: "Golang",
    description: "Go microservices",
    isActive: true,
  });
});

it("edits group details and toggles active status", async () => {
  fakeHttp.on("put", "/technical-groups/1", { ...javaGroup, name: "Java Platform" });
  fakeHttp.on("patch", "/technical-groups/1/status", { ...javaGroup, isActive: false });

  const { user } = renderAt(<TechnicalGroupManagementPage />, { route: "/technical-groups" });

  await screen.findByText("Java");

  // Edit via row action menu
  await user.click(screen.getByRole("button", { name: "Actions for Java" }));
  await user.click(await screen.findByText("Edit Group"));
  const nameInput = await screen.findByPlaceholderText("e.g. Java");
  await user.clear(nameInput);
  await user.type(nameInput, "Java Platform");
  await user.click(screen.getByRole("button", { name: "Save Changes" }));

  await waitFor(() => expect(fakeHttp.callsTo("put", "/technical-groups/1")).toHaveLength(1));
  expect(fakeHttp.callsTo("put", "/technical-groups/1")[0].data).toMatchObject({
    code: "JAVA",
    name: "Java Platform",
  });

  // Toggle status directly via status pill
  const activeButton = screen.getByRole("button", { name: "Active" });
  await user.click(activeButton);
  await waitFor(() => expect(fakeHttp.callsTo("patch", "/technical-groups/1/status")).toHaveLength(1));
  expect(fakeHttp.callsTo("patch", "/technical-groups/1/status")[0].params).toEqual({ active: false });
}, 15000);

it("blocks referenced delete and allows unreferenced delete", async () => {
  fakeHttp.on("get", "/technical-groups/1/is-referenced", true);
  fakeHttp.on("get", "/technical-groups/2/is-referenced", false);
  fakeHttp.on("delete", "/technical-groups/2", undefined);

  const { user } = renderAt(<TechnicalGroupManagementPage />, { route: "/technical-groups" });

  await screen.findByText("Java");

  // Attempt delete on referenced group -> should check is-referenced and NOT call DELETE
  await user.click(screen.getByRole("button", { name: "Actions for Java" }));
  await user.click(await screen.findByText("Delete Group"));
  await user.click(await screen.findByRole("button", { name: "Delete Group" }));

  await waitFor(() =>
    expect(fakeHttp.callsTo("get", "/technical-groups/1/is-referenced")).toHaveLength(1)
  );
  expect(fakeHttp.callsTo("delete", "/technical-groups/1")).toHaveLength(0);

  // Delete unreferenced group -> calls DELETE /technical-groups/2
  await user.click(screen.getByRole("button", { name: "Actions for Rust" }));
  await user.click(await screen.findByText("Delete Group"));
  await user.click(await screen.findByRole("button", { name: "Delete Group" }));

  await waitFor(() => expect(fakeHttp.callsTo("delete", "/technical-groups/2")).toHaveLength(1));
}, 15000);

it("hides write controls when user has read-only permission", async () => {
  grant("TECHNICAL_GROUP_READ");

  renderAt(<TechnicalGroupManagementPage />, { route: "/technical-groups" });

  await screen.findByText("Java");
  expect(screen.queryByRole("button", { name: "Add Group" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Actions for/ })).not.toBeInTheDocument();
});
