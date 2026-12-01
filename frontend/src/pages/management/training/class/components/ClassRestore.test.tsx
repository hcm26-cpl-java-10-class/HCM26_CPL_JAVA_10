import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { fakeHttp, httpError, type RecordedCall } from "@/test/fake-http";
import { grant } from "@/test/mocks";
import { renderAt } from "@/test/render";
import ClassListPage from "../ClassListPage";
vi.mock("@/api/axios",()=>import("@/test/mocks").then(m=>m.axiosModule()));
vi.mock("@/hooks/usePermissions",()=>import("@/test/mocks").then(m=>m.permissionsModule()));
vi.mock("@/components/layout/MainLayout",()=>import("@/test/mocks").then(m=>m.layoutModule()));
const archived={id:42,code:"ARCHIVED_CLASS",name:"Lớp đã ngừng sử dụng",status:"planning",isActive:false};
let restored=false;
beforeEach(()=>{
    fakeHttp.reset();restored=false;grant("CLASS_READ","CLASS_UPDATE");
    fakeHttp.on("get","/classes",(call:RecordedCall)=>(call.params as {active?:boolean})?.active===false&&!restored?[archived]:[]);
    fakeHttp.on("get","/classes/stats",{totalClasses:0});
    fakeHttp.on("post","/classes/42/restore",()=>{restored=true;return {...archived,isActive:true};});
});
async function openRestore(user:ReturnType<typeof renderAt>["user"]){
    await screen.findByText("ARCHIVED_CLASS");await user.click(screen.getByRole("button",{name:/Thao tác lớp ARCHIVED_CLASS/}));
    await user.click(screen.getByRole("menuitem",{name:"Khôi phục lớp"}));
}
it("loads archived classes and requires confirmation before restoring",async()=>{
    const {user}=renderAt(<ClassListPage/>,{route:"/classes?archived=true"});
    await openRestore(user);expect(fakeHttp.callsTo("get","/classes")[0].params).toMatchObject({active:false});
    expect(fakeHttp.callsTo("post","/classes/42/restore")).toHaveLength(0);
    await user.click(within(screen.getByRole("dialog")).getByRole("button",{name:"Hủy"}));
    expect(fakeHttp.callsTo("post","/classes/42/restore")).toHaveLength(0);
    await openRestore(user);await user.click(screen.getByRole("button",{name:"Xác nhận khôi phục"}));
    await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(fakeHttp.callsTo("post","/classes/42/restore")).toHaveLength(1);
    expect(await screen.findByText("Không có lớp đã ngừng sử dụng phù hợp.")).toBeInTheDocument();
});
it("hides restore without CLASS_UPDATE",async()=>{
    grant("CLASS_READ");const {user}=renderAt(<ClassListPage/>,{route:"/classes?archived=true"});
    await screen.findByText("ARCHIVED_CLASS");await user.click(screen.getByRole("button",{name:/Thao tác lớp ARCHIVED_CLASS/}));
    expect(screen.queryByRole("menuitem",{name:"Khôi phục lớp"})).not.toBeInTheDocument();
});
it("keeps the confirmation open when the server rejects restoration",async()=>{
    fakeHttp.on("post","/classes/42/restore",()=>{throw httpError(409);});
    const {user}=renderAt(<ClassListPage/>,{route:"/classes?archived=true"});await openRestore(user);
    await user.click(screen.getByRole("button",{name:"Xác nhận khôi phục"}));
    expect(await screen.findByRole("alert")).toHaveTextContent("Không thể khôi phục lớp");expect(restored).toBe(false);
});
