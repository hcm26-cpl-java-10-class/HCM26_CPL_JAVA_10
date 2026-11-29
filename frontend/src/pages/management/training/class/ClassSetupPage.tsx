import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { clsApi } from "@/api/features/cls.api";
import { MainLayout } from "@/components/layout/MainLayout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/common/NativeSelect";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { usePermissions } from "@/hooks/usePermissions";
import { ClassSetupForm } from "./components/ClassSetupForm";

export default function ClassSetupPage() {
    const [params, setParams] = useSearchParams();
    const [search, setSearch] = useState("");
    const { hasPermission } = usePermissions();
    const canRead = ["CLASS_READ", "PROGRAM_READ", "ASSIGNMENT_READ"].every(hasPermission);
    const raw = params.get("classId") || "";
    const classId = /^[1-9]\d*$/.test(raw) && Number.isSafeInteger(Number(raw)) ? Number(raw) : undefined;
    const list = useQuery({ queryKey: ["classes", "setup-picker", search], enabled: canRead,
        queryFn: async ({ signal }) => {
            const { data } = await clsApi.getClasses({ search, size: 100 }, signal);
            return Array.isArray(data) ? data : data.content;
        }, retry: false });
    return <MainLayout pathName={{ "class-setup": "Thiết lập lớp học" }}>
        <section className="space-y-5 rounded-lg border bg-card p-5">
            <h1 className="text-xl font-semibold">Thiết lập lớp học</h1>
            {!canRead ? <ApiErrorState locale="vi" error={undefined} kind="forbidden" resource="Thiết lập lớp học" /> : <>
                <div className="space-y-2"><Label htmlFor="setup-class-search">Tìm lớp nội bộ theo mã hoặc tên lớp</Label>
                    <Input id="setup-class-search" value={search} onChange={event => setSearch(event.target.value)} />
                    <Label htmlFor="setup-class-picker">Lớp học</Label>
                    <NativeSelect id="setup-class-picker" value={classId || ""} onChange={event => {
                        const next = new URLSearchParams(params);
                        if (event.target.value) next.set("classId", event.target.value); else next.delete("classId");
                        setParams(next);
                    }}>
                        <option value="">Chọn lớp học</option>
                        {classId && !list.data?.some(c => c.id === classId) && <option value={classId}>Mã nội bộ của lớp {classId}</option>}
                        {list.data?.map(c => <option key={c.id} value={c.id}>{c.code} · Mã nội bộ {c.id}</option>)}
                    </NativeSelect>
                    <p className="text-xs text-muted-foreground">Hiển thị tối đa 100 lớp nội bộ phù hợp.</p>
                    {list.isError && <ApiErrorState locale="vi" error={list.error} resource="danh sách lớp học" onRetry={() => void list.refetch()} />}
                </div>
                {classId ? <><Link className="text-sm underline" to={`/classes/${classId}?tab=info`}>Quay lại chi tiết lớp học</Link><ClassSetupForm key={classId} classId={classId} /></>
                    : <p>Chọn lớp để liên kết chương trình và phân công giảng viên.</p>}
            </>}
        </section>
    </MainLayout>;
}
