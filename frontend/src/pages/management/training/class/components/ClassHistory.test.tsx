import { screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { fakeHttp, httpError } from "@/test/fake-http";
import { grant } from "@/test/mocks";
import { renderAt } from "@/test/render";
import { ClassHistory } from "./ClassHistory";
vi.mock("@/api/axios",()=>import("@/test/mocks").then(m=>m.axiosModule()));
vi.mock("@/hooks/usePermissions",()=>import("@/test/mocks").then(m=>m.permissionsModule()));
beforeEach(()=>{fakeHttp.reset();grant("CLASS_READ");fakeHttp.on("get","/classes/42/history",{
    content:[{id:1,action:"UPDATED",actor:"Nguyễn Văn A",occurredAt:"2026-11-26T03:00:00Z",before:{name:"Lớp cũ"},after:{name:"Lớp mới"}}],
    number:0,totalPages:2,totalElements:21,
});});
it("renders real before/after changes and requests paging and filters",async()=>{
    const {user}=renderAt(<ClassHistory classId={42}/>,{route:"/classes/42"});
    expect(await screen.findByText("Cập nhật thông tin · Nguyễn Văn A")).toBeInTheDocument();
    await user.click(screen.getByText("Xem thay đổi"));expect(screen.getByText("Lớp cũ → Lớp mới")).toBeVisible();
    await user.click(screen.getByRole("button",{name:"Sau"}));
    await waitFor(()=>expect(fakeHttp.callsTo("get","/classes/42/history").at(-1)?.params).toMatchObject({page:1}));
    await user.selectOptions(screen.getByLabelText("Lọc hành động"),"CREATED");
    await waitFor(()=>expect(fakeHttp.callsTo("get","/classes/42/history").at(-1)?.params).toMatchObject({page:0,action:"CREATED"}));
    await user.type(screen.getByLabelText("Tìm lịch sử"),"Nguyễn");
    await waitFor(()=>expect(fakeHttp.callsTo("get","/classes/42/history").at(-1)?.params).toMatchObject({search:"Nguyễn"}));
    expect(fakeHttp.calls.every(call=>call.method==="get")).toBe(true);
});
it("handles errors and denies history loading without CLASS_READ",async()=>{
    fakeHttp.on("get","/classes/42/history",()=>{throw httpError(503);});
    const view=renderAt(<ClassHistory classId={42}/>,{route:"/classes/42"});
    expect(await screen.findByRole("alert")).toHaveTextContent("Không thể tải lịch sử lớp học");view.unmount();
    fakeHttp.reset();grant();renderAt(<ClassHistory classId={42}/>,{route:"/classes/42"});
    expect(screen.getByText("Bạn không có quyền xem lịch sử lớp.")).toBeInTheDocument();expect(fakeHttp.calls).toHaveLength(0);
});
