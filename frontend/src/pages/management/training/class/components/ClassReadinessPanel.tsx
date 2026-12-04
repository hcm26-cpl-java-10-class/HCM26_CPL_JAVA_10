import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { CheckCircle2, CircleHelp, CircleX, RefreshCw } from "lucide-react";
import { clsApi } from "@/api/features/cls.api";
import { Button } from "@/components/ui/button";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { Skeleton } from "@/components/ui/skeleton";
import { usePermissions } from "@/hooks/usePermissions";
import type { ExternalClass } from "@/types";
import { ClassModal } from "./ClassModal";
import { classReadinessKey } from "@/hooks/useClassInsights";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ClassSetupForm } from "./ClassSetupForm";

import { readinessLabels } from "./class-display";

const guidance: Record<string, string> = {
    basic: "Mở Thiết lập lớp học để liên kết chương trình đang hoạt động có mã hoặc tên khớp với thông tin lớp.",
    trainer: "Mở Thiết lập lớp học để phân công đúng giảng viên chính đã xác minh cho một môn học trong suốt thời gian đào tạo.",
    enrollment: "Mở Danh sách học viên để lưu ít nhất một học viên đang học. Tổng số học viên đang học và giữ chỗ không được vượt sĩ số dự kiến.",
    calendar: "Mở Lịch từ thanh bên để lưu ít nhất một buổi nội bộ chưa hủy trong thời gian lớp.",
    operations: "Điền loại hình và hình thức đào tạo. Lớp trực tuyến cần đường dẫn HTTP(S). Các hình thức còn lại cần phòng đủ sức chứa.",
};

export function ClassReadinessPanel({ classItem, onNavigate }: { classItem: ExternalClass; onNavigate: (tab: string) => void }) {
    const query = useQuery({ queryKey: classReadinessKey(classItem.id), queryFn: () => clsApi.getReadiness(classItem.id), refetchOnMount: "always" });
    const { hasPermission } = usePermissions();
    const [editing, setEditing] = useState(false);
    const [setupOpen, setSetupOpen] = useState(false);
    const canReadSetup = ["CLASS_READ", "PROGRAM_READ", "ASSIGNMENT_READ"].every(hasPermission);
    const data = query.data;
    const blocked = data?.blocked ?? data?.checks.filter(check => check.status === "BLOCKED").length ?? 0;
    const go = (target: string) => {
        if (target === "setup" && canReadSetup) setSetupOpen(true);
        else if (target === "edit" && hasPermission("CLASS_UPDATE")) setEditing(true);
        else if (target === "trainees" || target === "calendar") onNavigate(target);
    };
    return <section aria-label="Mức độ sẵn sàng khai giảng" className="rounded-lg border bg-card p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Mức độ sẵn sàng khai giảng</h2>
            <Button variant="outline" size="sm" disabled={!canReadSetup} onClick={() => setSetupOpen(true)}>Thiết lập lớp học</Button>
            <Button variant="ghost" size="sm" aria-label="Làm mới mức độ sẵn sàng" onClick={() => void query.refetch()} disabled={query.isFetching}>
                <RefreshCw className="size-4" /> Làm mới</Button></div>
        {query.isPending ? <div aria-label="Đang tải điều kiện khai giảng" role="status"><Skeleton className="h-5 w-72" /><Skeleton className="mt-3 h-28 w-full" /></div>
            : query.isError ? <ApiErrorState locale="vi" error={query.error} resource="điều kiện khai giảng" onRetry={() => void query.refetch()} />
            : data && <>
                {data.alertThreshold != null && <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    Cần xử lý trước khai giảng: còn {data.daysUntilStart} ngày. Lớp đang thiếu điều kiện tại mốc cảnh báo {data.alertThreshold} ngày.
                </p>}
                <p className="text-sm font-medium">Tiến độ chuẩn bị: {data.ready}/{data.checks.length} điều kiện sẵn sàng ({Math.round(data.ready / Math.max(data.checks.length, 1) * 100)}%).</p>
                <p className="text-xs text-muted-foreground">Lớp {classItem.code || classItem.name} · Mã nội bộ {data.classId}. Hệ thống kiểm tra cả thông tin lớp và dữ liệu liên kết.</p>
                <p className="text-sm" aria-live="polite">{data.ready}/{data.verified} điều kiện đã kiểm tra đạt yêu cầu, {data.unknown} chưa xác minh.{blocked > 0 && ` ${blocked} không thể kiểm tra.`}</p>
                <p className="text-xs text-muted-foreground">{data.checks.length} điều kiện. Các mục chưa xác minh hoặc không thể kiểm tra chưa được tính vào số mục đã kiểm tra.</p>
                <div role="progressbar" aria-label="Điều kiện đã kiểm tra" aria-valuemin={0} aria-valuemax={data.verified || 1}
                    aria-valuenow={data.ready} aria-valuetext={`${data.ready} trên ${data.verified} điều kiện đã kiểm tra đạt yêu cầu, ${data.unknown} chưa xác minh, ${blocked} không thể kiểm tra`}
                    className="h-2 overflow-hidden rounded bg-muted"><div className="h-full bg-emerald-600" style={{ width: `${data.verified ? data.ready / data.verified * 100 : 0}%` }} /></div>
                <ul className="divide-y">{data.checks.map(check => <li key={check.key} className="flex flex-wrap items-center gap-3 py-3">
                    {check.status === "READY" ? <CheckCircle2 className="size-5 text-emerald-600" />
                        : check.status === "UNKNOWN" || check.status === "BLOCKED" ? <CircleHelp className="size-5 text-amber-600" /> : <CircleX className="size-5 text-destructive" />}
                    <div className="min-w-0 flex-1"><div className="text-sm font-medium">{check.label} <span className="ml-2 text-xs text-muted-foreground">{readinessLabels[check.status]}</span></div>
                        <p className="text-sm text-muted-foreground">{check.reason}</p>
                        {check.status !== "READY" && <p className="mt-1 text-sm"><strong>Cách xử lý: </strong>{check.action || guidance[check.key]}</p>}</div>
                    {check.status !== "READY" && <Button variant="outline" size="sm" disabled={(check.target === "edit" && !hasPermission("CLASS_UPDATE")) || (check.target === "setup" && !canReadSetup)}
                        title={check.target === "edit" && !hasPermission("CLASS_UPDATE") ? "Bạn không có quyền chỉnh sửa lớp."
                            : check.target === "setup" && !canReadSetup ? "Bạn cần quyền xem lớp, chương trình và phân công." : undefined}
                        onClick={() => go(check.target)}>{check.target === "trainees" ? "Mở danh sách học viên" : check.target === "calendar" ? "Mở lịch đào tạo"
                            : check.target === "setup" ? "Mở thiết lập lớp học" : "Chỉnh sửa thông tin lớp"}</Button>}
                </li>)}</ul>
                <p className="text-xs text-muted-foreground">Cập nhật lúc {new Date(data.evaluatedAt).toLocaleString("vi-VN")}.</p>
            </>}
        {editing && hasPermission("CLASS_UPDATE") && <ClassModal open onOpenChange={setEditing} classItem={classItem} />}
        <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
            <DialogContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Thiết lập lớp học</DialogTitle></DialogHeader>
                {setupOpen && <ClassSetupForm key={classItem.id} classId={classItem.id} />}
            </DialogContent>
        </Dialog>
    </section>;
}
