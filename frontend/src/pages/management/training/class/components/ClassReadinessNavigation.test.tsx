import { configureStore } from "@reduxjs/toolkit";
import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import type { ClassReadiness } from "@/api/features/cls.api";
import authReducer from "@/store/slices/auth/authSlice";
import { fakeHttp, httpError } from "@/test/fake-http";
import { createTestQueryClient } from "@/test/render";

const menuState = vi.hoisted(() => ({ hideClasses: false }));
vi.mock("@/api/axios", () => import("@/test/mocks").then(m => m.axiosModule()));
vi.mock("@/components/layout/MainLayout", () => import("@/test/mocks").then(m => m.layoutModule()));
// Menu transport is isolated; AppRoutes, the registry, ProtectedRoute and RBAC run unchanged.
vi.mock("@/hooks/useSidebarMenus", () => ({
    useActiveModuleGroups: () => ({
        data: menuState.hideClasses ? [] : [{ id: "training", modules: [{ id: "classes", url: "/classes", requiredPermission: "SESSION_READ" }] }],
        isLoading: false, isError: false, refetch: vi.fn(),
    }),
}));

const permissions = ["CLASS_READ", "CLASS_UPDATE", "SESSION_READ", "ENROLLMENT_READ", "PROGRAM_READ", "ASSIGNMENT_READ"];
const pageState = { listSearch: "q=NAV&status=planning&page=2", source: "readiness" };
const classItem = (id: number) => ({
    id, code: `NAV_${id}`, name: `Navigation class ${id}`, status: "planning", traineeSource: "internal",
    startDate: "2026-11-14", endDate: "2027-01-13", plannedSize: 25, program: "FULLSTACK_JAVA",
    classAdmin: "admin@example.com", masterTrainer: "teacher@example.com", site: "HCM",
});
const readiness = (id: number): ClassReadiness => ({
    classId: id, ready: 0, verified: 3, unknown: 2, notReady: 3, enrolledTrainees: 0, evaluatedAt: "2026-11-07T01:00:00Z",
    checks: [
        { key: "basic", label: "Basic Information", status: "UNKNOWN", reason: "Program link unverified", target: "setup" },
        { key: "trainer", label: "Trainer Assignment", status: "UNKNOWN", reason: "Assignment unverified", target: "setup" },
        { key: "enrollment", label: "Trainee Enrollment", status: "NOT_READY", reason: "No trainees", target: "trainees" },
        { key: "calendar", label: "Calendar Readiness", status: "NOT_READY", reason: "No sessions", target: "calendar" },
        { key: "operations", label: "Operational Information", status: "NOT_READY", reason: "Location required", target: "edit" },
    ],
});

function renderApp(path = "/classes/42?tab=info&source=readiness#checks", granted = permissions) {
    window.history.replaceState({ usr: pageState, key: "test", idx: 0 }, "", path);
    const store = configureStore({
        reducer: { auth: authReducer },
        preloadedState: {
            auth: {
                ...authReducer(undefined, { type: "init" }), isAuthenticated: true, isAuthInitialized: true, token: "test-token",
                // ADMIN intentionally owns all UI permissions; use a limited operator to test denials.
                role: "STAFF", roles: ["STAFF"], permissions: granted, rolePermissions: { STAFF: granted },
            }
        },
    });
    const user = userEvent.setup();
    render(<Provider store={store}><QueryClientProvider client={createTestQueryClient()}><App /></QueryClientProvider></Provider>);
    return { user };
}

beforeEach(() => {
    fakeHttp.reset();
    menuState.hideClasses = false;
    localStorage.clear();
    fakeHttp.on("get", "/classes", [classItem(42), classItem(87)]);
    fakeHttp.on("get", "/classes/stats", {
        totalClasses: 2, inProgress: 0, upcomingClasses: 2, completedClasses: 0,
        asOf: "2026-11-07", upcomingThrough: "2026-12-07", timezone: "Asia/Ho_Chi_Minh"
    });
    for (const id of [42, 87]) {
        fakeHttp.on("get", `/classes/${id}`, classItem(id));
        fakeHttp.on("get", `/classes/${id}/readiness`, readiness(id));
        fakeHttp.on("get", `/classes/${id}/trainees`, []);
        fakeHttp.on("get", `/classes/${id}/schedule`, {
            classInfo: { id, code: `NAV_${id}`, name: `Navigation class ${id}`, startDate: "2026-11-16" },
            program: null,
            config: { slotHours: 4, slots: [{ slot: 1, start: "08:00", end: "12:00" }, { slot: 2, start: "13:00", end: "17:00" }], workingDays: [1, 2, 3, 4, 5], holidays: [] },
            hasSchedule: false,
            outdated: false,
            entries: [],
        });
        fakeHttp.on("get", `/classes/${id}/setup`, {
            classId: id, classCode: `NAV_${id}`, savedProgram: "FULLSTACK_JAVA", masterTrainer: "teacher@example.com",
            startDate: "2026-11-14", endDate: "2027-01-13", programLink: null, subjects: [], assignments: []
        });
    }
    fakeHttp.on("get", "/programs", { content: [], totalPages: 1 });
    fakeHttp.on("get", "/external/trainers", []);
    fakeHttp.on("get", "/external/data-source", { sampleData: false });
});

describe("Readiness navigation through the application router and RBAC", () => {
    it.each([0, 1])("opens real Thiết lập lớp học without adding a FAMS tab or leaving Class Details %s", async (index) => {
        const { user } = renderApp();
        const buttons = await screen.findAllByRole("button", { name: "Mở thiết lập lớp học" });
        await user.click(buttons[index]);
        expect(await within(await screen.findByRole("dialog")).findByRole("heading", { name: "Liên kết chương trình đào tạo" })).toBeInTheDocument();
        expect(window.location.pathname + window.location.search + window.location.hash).toBe("/classes/42?tab=info&source=readiness#checks");
        expect(screen.getAllByRole("tab", { hidden: true })).toHaveLength(5);
        expect(fakeHttp.calls.every(call => call.method === "get")).toBe(true);
    });

    it.each([
        ["/classes/42", 42, "Mở danh sách học viên", "trainees", "Danh sách học viên"],
        ["/classes/42", 42, "Mở lịch đào tạo", "calendar", "Lịch đào tạo"],
        ["/class-details/87", 87, "Mở danh sách học viên", "trainees", "Danh sách học viên"],
        ["/class-details/87", 87, "Mở lịch đào tạo", "calendar", "Lịch đào tạo"],
        ["/training-operations/class-details/NAV_42", 42, "Mở danh sách học viên", "trainees", "Danh sách học viên"],
        ["/training-operations/class-details/NAV_42", 42, "Mở lịch đào tạo", "calendar", "Lịch đào tạo"],
    ] as const)("%s: %s %s stays on the current class", async (path, id, button, tab, label) => {
        const { user } = renderApp(`${path}?tab=info&source=readiness#checks`);
        await user.click(await screen.findByRole("button", { name: button }));
        expect(screen.getByRole("tab", { name: label })).toHaveAttribute("data-state", "active");
        expect(window.location.pathname).toBe(path);
        expect(new URLSearchParams(window.location.search).get("tab")).toBe(tab);
        expect(new URLSearchParams(window.location.search).get("source")).toBe("readiness");
        expect(window.location.hash).toBe("#checks");
        expect(window.history.state.usr).toEqual(pageState);
        const heading = screen.getByRole("heading", { name: `Chi tiết lớp học: NAV_${id}` });
        expect(heading).toBeInTheDocument();
        expect(within(heading.closest("header")!).getByRole("link", { name: "Về danh sách lớp" })).toHaveAttribute("href", `/classes?${pageState.listSearch}`);
        expect(screen.getAllByRole("tab")).toHaveLength(5);
        await waitFor(() => expect(fakeHttp.callsTo("get", tab === "trainees" ? `/classes/${id}/trainees` : `/classes/${id}/schedule`)).toHaveLength(1));
    });

    it("opens the existing edit modal prefilled for this class without navigating or writing", async () => {
        const { user } = renderApp();
        await user.click(await screen.findByRole("button", { name: "Chỉnh sửa thông tin lớp" }));
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByLabelText(/Mã lớp học/)).toHaveValue("NAV_42");
        expect(within(dialog).getByLabelText(/Tên hiển thị lớp học/)).toHaveValue("Navigation class 42");
        expect(window.location.pathname + window.location.search).toBe("/classes/42?tab=info&source=readiness");
        expect(fakeHttp.calls.every(call => call.method === "get")).toBe(true);
    });

    it("disables edit when CLASS_UPDATE is missing and keeps the page accessible", async () => {
        const { user } = renderApp(undefined, permissions.filter(p => p !== "CLASS_UPDATE"));
        const button = await screen.findByRole("button", { name: "Chỉnh sửa thông tin lớp" });
        expect(button).toBeDisabled();
        expect(button).toHaveAttribute("title", "Bạn không có quyền chỉnh sửa lớp.");
        await user.click(button);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(window.location.pathname).toBe("/classes/42");
    });

    it("shows trainee permission denial in the current tab without 404 or a forbidden API request", async () => {
        const { user } = renderApp(undefined, permissions.filter(p => p !== "ENROLLMENT_READ"));
        await user.click(await screen.findByRole("button", { name: "Mở danh sách học viên" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Bạn không có quyền xem hồ sơ học viên");
        expect(window.location.pathname).toBe("/classes/42");
        expect(fakeHttp.callsTo("get", "/classes/42/trainees")).toHaveLength(0);
    });

    it("shows a calendar API 403 in the current tab", async () => {
        fakeHttp.on("get", "/classes/42/schedule", () => { throw httpError(403); });
        const { user } = renderApp();
        await user.click(await screen.findByRole("button", { name: "Mở lịch đào tạo" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Không có quyền truy cập");
        expect(window.location.pathname).toBe("/classes/42");
        expect(new URLSearchParams(window.location.search).get("tab")).toBe("calendar");
    });

    it("renders Class Calendar as read-only and routes to the Sidebar Calendar workspace with unsaved-changes guard", async () => {
        fakeHttp.on("get", "/classes/42/schedule", {
            classInfo: { id: 42, code: "NAV_42", name: "Navigation class 42", startDate: "2026-11-16", programCode: "BACKEND_JAVA" },
            program: { id: 10, code: "BACKEND_JAVA", name: "Java Backend", courses: [{ id: 101, code: "JAVA-CORE", name: "Java Core", durationHours: 4, orderIndex: 1, slotsNeeded: 1 }] },
            config: { slotHours: 4, slots: [{ slot: 1, start: "08:00", end: "12:00" }, { slot: 2, start: "13:00", end: "17:00" }], workingDays: [1, 2, 3, 4, 5], holidays: [] },
            hasSchedule: true,
            outdated: false,
            entries: [{ id: "e-42", classId: 42, courseId: 101, courseCode: "JAVA-CORE", courseName: "Java Core", date: "2026-11-16", slot: 1, startTime: "08:00", endTime: "12:00", order: 1, isManual: false }],
        });
        const { user } = renderApp(undefined, [...permissions, "SESSION_UPDATE"]);
        await user.click(await screen.findByRole("button", { name: "Mở lịch đào tạo" }));
        expect(await screen.findByText("Chỉ xem")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Manual Edit/ })).not.toBeInTheDocument();

        const openInCalendar = screen.getByRole("link", { name: /Mở trong Lịch/i });
        expect(openInCalendar).toHaveAttribute("href", "/calendar?tab=schedule&classId=42");
        await user.click(openInCalendar);

        expect(window.location.pathname).toBe("/calendar");
        expect(new URLSearchParams(window.location.search).get("classId")).toBe("42");

        await user.click(await screen.findByRole("button", { name: /Manual Edit/i }));
        await user.click(screen.getAllByText(/Add session/i)[0]);
        await user.click(screen.getByRole("button", { name: "Confirm" }));
        await user.click(screen.getByRole("tab", { name: /Weekly Timetable/i }));
        await user.click(within(await screen.findByRole("dialog", { name: "Unsaved Changes" })).getByRole("button", { name: "Stay" }));
        expect(new URLSearchParams(window.location.search).get("tab")).toBe("schedule");
    });

    it.each(["/classes", "/classes/42", "/class-details/87", "/training-operations/class-details/NAV_42"])(
        "routes %s to the existing 403 page when its route permission is missing", async (path) => {
            renderApp(path, ["CLASS_READ"]);
            expect(await screen.findByRole("heading", { name: "403" })).toBeInTheDocument();
            expect(window.location.pathname).toBe("/unauthorized");
            expect(fakeHttp.callsTo("get", "/classes/42")).toHaveLength(0);
        });

    it("keeps genuine missing routes as 404", async () => {
        renderApp("/missing-readiness-route");
        expect(await screen.findByRole("heading", { name: "404" })).toBeInTheDocument();
        expect(window.location.pathname).toBe("/not-found-page");
    });

    it("treats a known Class List route omitted from the permitted menu as 403", async () => {
        menuState.hideClasses = true;
        renderApp("/classes", ["CLASS_READ"]);
        expect(await screen.findByRole("heading", { name: "403" })).toBeInTheDocument();
        expect(window.location.pathname).toBe("/unauthorized");
    });

    it("returns from a readiness tab to Class List with the original filters", async () => {
        const { user } = renderApp();
        await user.click(await screen.findByRole("button", { name: "Mở danh sách học viên" }));
        await user.click(screen.getByRole("link", { name: "Về danh sách lớp" }));
        expect(window.location.pathname).toBe("/classes");
        expect(window.location.search).toBe(`?${pageState.listSearch}`);
        expect(await screen.findByRole("textbox", { name: "Tìm lớp học" })).toHaveValue("NAV");
    });
});
