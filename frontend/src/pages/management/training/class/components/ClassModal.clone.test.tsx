import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeHttp, pageOf } from "@/test/fake-http";
import { grant } from "@/test/mocks";
import { renderAt } from "@/test/render";
import ClassListPage from "../ClassListPage";
import { ClassModal } from "./ClassModal";
import { chooseMasterTrainer } from "./classModalTestUtils";

vi.mock("@/api/axios", () => import("@/test/mocks").then(m => m.axiosModule()));
vi.mock("@/hooks/usePermissions", () => import("@/test/mocks").then(m => m.permissionsModule()));
vi.mock("@/components/layout/MainLayout", () => import("@/test/mocks").then(m => m.layoutModule()));

const source = {
    id: 42, code: "SOURCE_CLASS", name: "Lớp Java", status: "completed", program: "FULLSTACK_JAVA", programId: 100,
    site: "HCM", traineeType: "Fresher", deliveryType: "Class", formatType: "Online", location: "https://example.test/class",
    startDate: "2020-01-01", endDate: "2020-06-01", plannedSize: 20, enrolledTrainees: 18,
    classAdmin: "Quản lý cũ", masterTrainer: "Giảng viên cũ", masterTrainerId: 999,
};

beforeEach(() => {
    fakeHttp.reset();
    grant("CLASS_CREATE", "CLASS_READ");
    fakeHttp.on("get", "/classes", [source]);
    fakeHttp.on("get", "/classes/stats", { totalClasses: 1 });
    fakeHttp.on("get", "/programs", pageOf([{ id: 100, code: "FULLSTACK_JAVA", name: "Đào tạo Java", status: "ACTIVE", isActive: true }]));
    fakeHttp.on("get", "/users", pageOf([{ id: 1, name: "Quản lý mới" }]));
    fakeHttp.on("get", "/trainers/options", pageOf([{ id: 10, trainerCode: "TR_10", fullName: "Giảng viên mới", status: "ACTIVE", source: "INTERNAL" }]));
    fakeHttp.on("get", "/trainers/data-source", { source: "INTERNAL", approved: true, sampleData: false });
    fakeHttp.on("get", "/classes/code-suggestion", { code: "HCM26_FR_JAVA_02" });
    fakeHttp.on("post", "/classes", { ...source, id: 43, code: "HCM26_FR_JAVA_02", status: "planning" });
});

describe("Class duplication", () => {
    it("prefills profile fields but resets identity, people, dates and lifecycle", async () => {
        renderAt(<ClassModal open onOpenChange={vi.fn()} cloneSource={source} />, { route: "/classes" });
        await waitFor(() => expect(screen.getByLabelText(/^Mã lớp học/)).toHaveValue("HCM26_FR_JAVA_02"));
        expect(screen.getByRole("heading", { name: "Nhân bản lớp học: SOURCE_CLASS" })).toBeInTheDocument();
        expect(screen.getByLabelText(/^Tên hiển thị/)).toHaveValue(source.name);
        expect(screen.getByLabelText(/^Chương trình đào tạo/)).toHaveValue("FULLSTACK_JAVA — Đào tạo Java");
        expect(screen.getByLabelText(/^Trạng thái lớp học/)).toHaveValue("planning");
        expect(screen.getByLabelText(/^Quản lý lớp/)).toHaveValue("");
        expect(screen.getByLabelText(/^Giảng viên chính/)).toHaveValue("");
        expect(screen.getByLabelText(/^Ngày bắt đầu/)).not.toHaveValue(source.startDate);
        expect(screen.getByLabelText("Tự động sinh mã lớp")).toBeChecked();
    });

    it("uses Create Class with a new code and only profile fields without changing the source", async () => {
        const before = JSON.stringify(source);
        const close = vi.fn();
        const { user } = renderAt(<ClassModal open onOpenChange={close} cloneSource={source} />, { route: "/classes" });
        await waitFor(() => expect(screen.getByLabelText(/^Mã lớp học/)).toHaveValue("HCM26_FR_JAVA_02"));
        await user.selectOptions(screen.getByLabelText(/^Quản lý lớp/), "1");
        await chooseMasterTrainer(user, "TR_10 — Giảng viên mới");
        fireEvent.change(screen.getByLabelText(/^Ngày bắt đầu/), { target: { value: "2026-12-01" } });
        fireEvent.change(screen.getByLabelText(/^Ngày kết thúc/), { target: { value: "2027-03-01" } });
        await user.click(screen.getByRole("button", { name: "Tạo lớp học" }));
        await waitFor(() => expect(close).toHaveBeenCalledWith(false));
        const call = fakeHttp.callsTo("post", "/classes")[0];
        expect(call.params).toEqual({ autoGenerateCode: true, programId: 100 });
        expect(call.data).toMatchObject({ status: "planning", classAdmin: "Quản lý mới", classAdminId: 1, masterTrainerId: 10, startDate: "2026-12-01" });
        for (const field of ["id", "enrolledTrainees", "sessions", "marks", "budget", "history"]) expect(call.data).not.toHaveProperty(field);
        expect(fakeHttp.calls.filter(c => c.method !== "get")).toHaveLength(1);
        expect(JSON.stringify(source)).toEqual(before);
    });

    it("opens duplication from the action menu for a user who can create classes", async () => {
        const { user } = renderAt(<ClassListPage />, { route: "/classes" });
        await screen.findByRole("table");
        await user.click(screen.getByRole("button", { name: /Thao tác lớp SOURCE_CLASS/ }));
        await user.click(screen.getByRole("menuitem", { name: "Nhân bản lớp học" }));
        expect(await screen.findByRole("dialog")).toHaveAccessibleName("Nhân bản lớp học: SOURCE_CLASS");
    });

    it("does not offer duplication without CLASS_CREATE", async () => {
        grant("CLASS_READ");
        const { user } = renderAt(<ClassListPage />, { route: "/classes" });
        await screen.findByRole("table");
        await user.click(screen.getByRole("button", { name: /Thao tác lớp SOURCE_CLASS/ }));
        expect(within(screen.getByRole("menu")).queryByRole("menuitem", { name: "Nhân bản lớp học" })).not.toBeInTheDocument();
    });
});
