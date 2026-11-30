import { screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { fakeHttp, httpError } from "@/test/fake-http";
import { grant } from "@/test/mocks";
import { renderAt } from "@/test/render";
import { ClassApprovalPanel } from "./ClassApprovalPanel";

vi.mock("@/api/axios", () => import("@/test/mocks").then(module => module.axiosModule()));
vi.mock("@/hooks/usePermissions", () => import("@/test/mocks").then(module => module.permissionsModule()));

const path = "/classes/42/approval";
const pending = { enabled: true, canRequest: false, canDecide: false, status: "REQUESTED", attempt: 2 };
beforeEach(() => {
    fakeHttp.reset();
    grant("CLASS_READ");
});

it("only offers a request when the backend enables it", async () => {
    fakeHttp.on("get", path, { enabled: false, message: "Chưa bật quy trình phê duyệt khai giảng." });
    renderAt(<ClassApprovalPanel classId={42} />, { route: "/" });
    expect(await screen.findByText("Chưa bật quy trình phê duyệt khai giảng.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Gửi yêu cầu phê duyệt" })).not.toBeInTheDocument();
    expect(fakeHttp.callsTo("post", path + "/request")).toHaveLength(0);
});

it("submits a request and displays the state returned by the backend", async () => {
    fakeHttp.on("get", path, { enabled: true, canRequest: true });
    fakeHttp.on("post", path + "/request", pending);
    const { user } = renderAt(<ClassApprovalPanel classId={42} />, { route: "/" });
    await user.click(await screen.findByRole("button", { name: "Gửi yêu cầu phê duyệt" }));
    expect(await screen.findByText("Chờ phê duyệt")).toBeInTheDocument();
    expect(fakeHttp.callsTo("post", path + "/request")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Phê duyệt" })).not.toBeInTheDocument();
});

it("asks the reviewer for a reason and sends the current attempt", async () => {
    fakeHttp.on("get", path, { ...pending, canDecide: true });
    fakeHttp.on("post", path + "/decision", () => { throw httpError(409); });
    const { user } = renderAt(<ClassApprovalPanel classId={42} />, { route: "/" });
    const reject = await screen.findByRole("button", { name: "Từ chối" });
    expect(reject).toBeDisabled();
    await user.type(screen.getByLabelText("Lý do xử lý"), "Cần bổ sung lịch học");
    await user.click(reject);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(fakeHttp.callsTo("post", path + "/decision")[0].data)
        .toEqual({ attempt: 2, approved: false, reason: "Cần bổ sung lịch học" });
    await waitFor(() => expect(reject).toBeEnabled());
    expect(screen.getByLabelText("Lý do xử lý")).toHaveValue("Cần bổ sung lịch học");
});
