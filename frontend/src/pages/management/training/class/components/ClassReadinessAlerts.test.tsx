import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { fakeHttp, httpError } from "@/test/fake-http";
import { grant } from "@/test/mocks";
import { renderAt } from "@/test/render";
import ClassListPage from "../ClassListPage";
import { ClassReadinessPanel } from "./ClassReadinessPanel";

vi.mock("@/api/axios", () => import("@/test/mocks").then(m => m.axiosModule()));
vi.mock("@/hooks/usePermissions", () => import("@/test/mocks").then(m => m.permissionsModule()));
vi.mock("@/components/layout/MainLayout", () => import("@/test/mocks").then(m => m.layoutModule()));

const evaluation = { classId: 1, checks: [
    { key: "basic", label: "Thông tin lớp", status: "READY", reason: "Đã xác minh", target: "edit" },
    { key: "enrollment", label: "Học viên", status: "NOT_READY", reason: "Chưa có học viên", target: "trainees" },
], ready: 1, verified: 2, unknown: 0, notReady: 1, blocked: 0, enrolledTrainees: 0,
    evaluatedAt: "2026-11-26T01:00:00Z", daysUntilStart: 1, alertThreshold: 1 };

beforeEach(() => {
    fakeHttp.reset();grant("CLASS_READ");
    fakeHttp.on("get", "/classes", [{ id: 1, code: "URGENT_CLASS", status: "planning" }, { id: 2, code: "READY_CLASS", status: "planning" }]);
    fakeHttp.on("get", "/classes/stats", { totalClasses: 2 });
    fakeHttp.on("get", "/classes/readiness-alerts", [{ classId: 1, code: "URGENT_CLASS", daysUntilStart: 1, threshold: 1, readiness: evaluation }]);
});

it("filters using backend readiness, preserves the URL, and makes no write request", async () => {
    const { user }=renderAt(<ClassListPage />, { route: "/classes" });
    await screen.findByRole("link", { name: "READY_CLASS" });
    expect(fakeHttp.callsTo("get", "/classes/readiness-alerts")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Cần xử lý gấp" }));
    await waitFor(()=>expect(screen.queryByRole("link", { name: "READY_CLASS" })).not.toBeInTheDocument());
    expect(await screen.findByText("Còn 1 ngày · 1/2 điều kiện sẵn sàng")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("urgent=true");
    expect(fakeHttp.calls.filter(call=>call.method!=="get")).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Cần xử lý gấp" }));
    expect(await screen.findByRole("link", { name: "READY_CLASS" })).toBeInTheDocument();
});

it("shows a retryable error instead of treating unavailable readiness as an empty result", async () => {
    fakeHttp.on("get", "/classes/readiness-alerts", ()=>{throw httpError(503);});
    renderAt(<ClassListPage />, { route: "/classes?urgent=true" });
    expect(await screen.findByRole("alert")).toHaveTextContent("Không thể kiểm tra các lớp cần xử lý gấp");
    expect(within(screen.getByRole("alert")).getByRole("button", { name: "Thử lại" })).toBeInTheDocument();
});

it("shows the actual preparation score and threshold warning in class details", async () => {
    fakeHttp.on("get", "/classes/1/readiness", evaluation);
    renderAt(<ClassReadinessPanel classItem={{ id: 1 }} onNavigate={vi.fn()} />, { route: "/classes/1" });
    expect(await screen.findByText("Tiến độ chuẩn bị: 1/2 điều kiện sẵn sàng (50%).")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("mốc cảnh báo 1 ngày");
});
