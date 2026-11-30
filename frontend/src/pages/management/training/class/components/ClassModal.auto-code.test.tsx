import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeHttp, httpError, pageOf, type RecordedCall } from "@/test/fake-http";
import { renderAt } from "@/test/render";
import { ClassModal } from "./ClassModal";

vi.mock("@/api/axios", () => import("@/test/mocks").then(module => module.axiosModule()));

const saved = {
    id: 42, code: "EXISTING_CLASS", name: "Lớp hiện có", status: "planning", program: "FULLSTACK_JAVA",
    startDate: "2026-06-01", endDate: "2026-12-01", plannedSize: 20, site: "HCM", traineeType: "Fresher",
    classAdmin: "Quản lý lớp", masterTrainer: "Giảng viên", deliveryType: "Class", formatType: "Offline",
};

beforeEach(() => {
    fakeHttp.reset();
    fakeHttp.on("get", "/programs", pageOf([
        { id: 100, code: "FULLSTACK_JAVA", name: "Đào tạo Java", status: "ACTIVE", isActive: true },
        { id: 101, code: "PYTHON", name: "Đào tạo Python", status: "ACTIVE", isActive: true },
    ]));
    fakeHttp.on("get", "/users", pageOf([{ id: 1, name: "Quản lý lớp" }]));
    fakeHttp.on("get", "/trainers/options", pageOf([{ id: 10, fullName: "Giảng viên", status: "ACTIVE", source: "INTERNAL" }]));
    fakeHttp.on("get", "/trainers/data-source", { source: "INTERNAL", approved: true, sampleData: false });
    fakeHttp.on("get", "/classes/code-suggestion", { code: "HCM26_FR_JAVA_01" });
    fakeHttp.on("post", "/classes", { ...saved, code: "HCM26_FR_JAVA_02" });
});

const codeField = () => screen.getByLabelText(/^Mã lớp học/);
const programField = () => screen.getByLabelText(/^Chương trình đào tạo/);
const autoMode = () => screen.getByLabelText("Tự động sinh mã lớp");

async function selectProgram(user: ReturnType<typeof renderAt>["user"]) {
    fireEvent.change(screen.getByLabelText(/^Ngày bắt đầu/), { target: { value: "2026-06-01" } });
    await screen.findByRole("option", { name: "FULLSTACK_JAVA — Đào tạo Java" });
    await user.selectOptions(programField(), "100");
    await waitFor(() => expect(codeField()).toHaveValue("HCM26_FR_JAVA_01"));
}

async function selectPeople(user: ReturnType<typeof renderAt>["user"]) {
    await user.selectOptions(screen.getByLabelText(/^Quản lý lớp/), "1");
    await user.selectOptions(screen.getByLabelText(/^Giảng viên chính/), "10");
}

describe("ClassModal automatic class codes", () => {
    it("waits for real form context and requests the suggestion from the backend", async () => {
        const { user } = renderAt(<ClassModal open onOpenChange={vi.fn()} />, { route: "/classes" });
        expect(autoMode()).toBeChecked();
        expect(codeField()).toHaveAttribute("readonly");
        expect(fakeHttp.callsTo("get", "/classes/code-suggestion")).toHaveLength(0);
        await selectProgram(user);
        expect(fakeHttp.callsTo("get", "/classes/code-suggestion")[0].params).toEqual({
            site: "HCM", startDate: "2026-06-01", traineeType: "Fresher", programId: 100,
        });
    });

    it("refreshes for region, year, trainee type and program but avoids re-fetching for a day in the same year", async () => {
        fakeHttp.on("get", "/classes/code-suggestion", (call: RecordedCall) => {
            const context = call.params as { site: string; startDate: string; traineeType: string; programId: number };
            return { code: `${context.site}${context.startDate.slice(2, 4)}_${context.traineeType === "Intern" ? "IN" : "FR"}_${context.programId === 101 ? "PYTHON" : "JAVA"}_01` };
        });
        const { user } = renderAt(<ClassModal open onOpenChange={vi.fn()} />, { route: "/classes" });
        await selectProgram(user);
        fireEvent.change(screen.getByLabelText(/^Ngày bắt đầu/), { target: { value: "2026-07-01" } });
        expect(fakeHttp.callsTo("get", "/classes/code-suggestion")).toHaveLength(1);
        await user.selectOptions(screen.getByLabelText(/^Khu vực/), "HN");
        await waitFor(() => expect(codeField()).toHaveValue("HN26_FR_JAVA_01"));
        fireEvent.change(screen.getByLabelText(/^Ngày bắt đầu/), { target: { value: "2027-06-01" } });
        await waitFor(() => expect(codeField()).toHaveValue("HN27_FR_JAVA_01"));
        await user.selectOptions(screen.getByLabelText("Đối tượng"), "Intern");
        await waitFor(() => expect(codeField()).toHaveValue("HN27_IN_JAVA_01"));
        await user.selectOptions(programField(), "101");
        await waitFor(() => expect(codeField()).toHaveValue("HN27_IN_PYTHON_01"));
        expect(fakeHttp.callsTo("get", "/classes/code-suggestion")).toHaveLength(5);
    });

    it("keeps the manually entered code across context changes and mode switches", async () => {
        const { user } = renderAt(<ClassModal open onOpenChange={vi.fn()} />, { route: "/classes" });
        await selectProgram(user);
        await user.click(autoMode());
        expect(codeField()).not.toHaveAttribute("readonly");
        expect(codeField()).toHaveValue("HCM26_FR_JAVA_01");
        fireEvent.change(codeField(), { target: { value: "MANUAL_CLASS_01" } });
        await user.selectOptions(screen.getByLabelText(/^Khu vực/), "HN");
        expect(codeField()).toHaveValue("MANUAL_CLASS_01");
        expect(fakeHttp.callsTo("get", "/classes/code-suggestion")).toHaveLength(1);
        await user.click(autoMode());
        await waitFor(() => expect(fakeHttp.callsTo("get", "/classes/code-suggestion")).toHaveLength(2));
        await user.click(autoMode());
        expect(codeField()).toHaveValue("MANUAL_CLASS_01");
    });

    it("asks the backend to allocate at save even when another class already uses the preview", async () => {
        const close = vi.fn();
        const { user } = renderAt(<ClassModal open onOpenChange={close} existingClasses={[{ ...saved, code: "HCM26_FR_JAVA_01" }]} />, { route: "/classes" });
        await selectProgram(user);
        await selectPeople(user);
        await user.click(screen.getByRole("button", { name: "Tạo lớp học" }));
        await waitFor(() => expect(close).toHaveBeenCalledWith(false));
        const request = fakeHttp.callsTo("post", "/classes")[0];
        expect(request.params).toEqual({ autoGenerateCode: true, programId: 100 });
        expect(request.data).toMatchObject({ code: "HCM26_FR_JAVA_01", program: "FULLSTACK_JAVA" });
    });

    it("rejects an existing manual code before saving and sends normal manual creates without generation options", async () => {
        const { user } = renderAt(<ClassModal open onOpenChange={vi.fn()} existingClasses={[saved]} />, { route: "/classes" });
        await selectProgram(user);
        await selectPeople(user);
        await user.click(autoMode());
        fireEvent.change(codeField(), { target: { value: saved.code } });
        await user.click(screen.getByRole("button", { name: "Tạo lớp học" }));
        expect(await screen.findByText(/đã tồn tại trong hệ thống/)).toBeInTheDocument();
        expect(fakeHttp.callsTo("post", "/classes")).toHaveLength(0);
        fireEvent.change(codeField(), { target: { value: "MANUAL_NEW_CLASS" } });
        await user.click(screen.getByRole("button", { name: "Tạo lớp học" }));
        await waitFor(() => expect(fakeHttp.callsTo("post", "/classes")).toHaveLength(1));
        expect(fakeHttp.callsTo("post", "/classes")[0].params).toBeUndefined();
    });

    it("shows Vietnamese suggestion errors and allows a manual fallback", async () => {
        fakeHttp.on("get", "/classes/code-suggestion", () => { throw httpError(500); });
        const { user } = renderAt(<ClassModal open onOpenChange={vi.fn()} />, { route: "/classes" });
        await screen.findByRole("option", { name: "FULLSTACK_JAVA — Đào tạo Java" });
        await user.selectOptions(programField(), "100");
        expect(await screen.findByText("Không thể đề xuất mã lớp. Vui lòng thử lại hoặc chuyển sang nhập thủ công.")).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Tạo lớp học" }));
        expect(fakeHttp.callsTo("post", "/classes")).toHaveLength(0);
        await user.click(autoMode());
        expect(codeField()).not.toHaveAttribute("readonly");
        fireEvent.change(codeField(), { target: { value: "MANUAL_FALLBACK" } });
        expect(codeField()).toHaveValue("MANUAL_FALLBACK");
    });

    it("ignores a delayed response for an earlier program selection", async () => {
        let finish!: (value: { code: string }) => void;
        fakeHttp.on("get", "/classes/code-suggestion", (call: RecordedCall) =>
            (call.params as { programId: number }).programId === 100
                ? new Promise(resolve => { finish = resolve; }) : { code: "HCM26_FR_PYTHON_01" });
        const { user } = renderAt(<ClassModal open onOpenChange={vi.fn()} />, { route: "/classes" });
        await screen.findByRole("option", { name: "FULLSTACK_JAVA — Đào tạo Java" });
        await user.selectOptions(programField(), "100");
        await waitFor(() => expect(finish).toBeDefined());
        await user.selectOptions(programField(), "101");
        await waitFor(() => expect(codeField()).toHaveValue("HCM26_FR_PYTHON_01"));
        await act(async () => finish({ code: "HCM26_FR_JAVA_01" }));
        expect(codeField()).toHaveValue("HCM26_FR_PYTHON_01");
    });

    it("does not propose or replace codes when editing even when the context changes", async () => {
        fakeHttp.on("put", "/classes/42", saved);
        const { user } = renderAt(<ClassModal open onOpenChange={vi.fn()} classItem={saved} />, { route: "/classes" });
        await screen.findByRole("option", { name: "PYTHON — Đào tạo Python" });
        expect(screen.queryByLabelText("Tự động sinh mã lớp")).not.toBeInTheDocument();
        await user.selectOptions(programField(), "101");
        await user.selectOptions(screen.getByLabelText(/^Khu vực/), "HN");
        fireEvent.change(screen.getByLabelText(/^Ngày bắt đầu/), { target: { value: "2026-07-01" } });
        expect(codeField()).toHaveValue(saved.code);
        await user.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
        await waitFor(() => expect(fakeHttp.callsTo("put", "/classes/42")).toHaveLength(1));
        expect(fakeHttp.callsTo("put", "/classes/42")[0].data).toMatchObject({ code: saved.code, program: "PYTHON", site: "HN" });
        expect(fakeHttp.callsTo("get", "/classes/code-suggestion")).toHaveLength(0);
    });
});
