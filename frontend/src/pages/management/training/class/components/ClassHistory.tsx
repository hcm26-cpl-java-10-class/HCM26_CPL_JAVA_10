import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { clsApi } from "@/api/features/cls.api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/common/NativeSelect";
import { usePermissions } from "@/hooks/usePermissions";
import { approvalStatusLabels, classStatusLabel, trainingValue } from "./class-display";
import { getClassStatusMeta } from "@/utils/class.utils";

const actions: Record<string, string> = {
    CREATED: "Tạo lớp", UPDATED: "Cập nhật thông tin", DEACTIVATED: "Vô hiệu hóa", RESTORED: "Khôi phục",
    APPROVAL_REQUESTED: "Yêu cầu phê duyệt", APPROVAL_APPROVED: "Phê duyệt khai giảng", APPROVAL_REJECTED: "Từ chối khai giảng",
};
const fields: Record<string, string> = {
    code: "Mã lớp", name: "Tên lớp", status: "Trạng thái lớp", site: "Khu vực", traineeType: "Đối tượng",
    program: "Chương trình đào tạo", startDate: "Ngày bắt đầu", endDate: "Ngày kết thúc", plannedSize: "Sĩ số dự kiến",
    classAdmin: "Quản lý lớp", classAdminId: "Mã quản lý lớp", approvalAttempt: "Lần gửi", masterTrainer: "Giảng viên chính", masterTrainerId: "Mã giảng viên", deliveryType: "Loại hình triển khai",
    formatType: "Hình thức đào tạo", location: "Địa điểm", isActive: "Đang sử dụng", decision: "Kết quả phê duyệt", reason: "Lý do",
    skills: "Kỹ năng", linkedProgramId: "Chương trình liên kết", linkedProgramVersion: "Phiên bản chương trình", programLinkActive: "Liên kết đang hoạt động",
    assignedTrainerId: "Giảng viên được phân công", programSubjectId: "Môn học của chương trình", assignmentFrom: "Bắt đầu phân công", assignmentTo: "Kết thúc phân công",
};
function valueText(key: string, value: unknown) {
    if (value == null || value === "") return "Chưa có";
    if (key === "status") return classStatusLabel(getClassStatusMeta(String(value)).label);
    if (key === "decision") return approvalStatusLabels[value as keyof typeof approvalStatusLabels] ?? String(value);
    if (["traineeType", "formatType", "deliveryType"].includes(key)) return trainingValue(String(value));
    if (typeof value === "boolean") return value ? "Có" : "Không";
    return String(value);
}

export function ClassHistory({ classId }: { classId: number }) {
    const { hasPermission } = usePermissions();
    const [search, setSearch] = useState("");
    const [queryText, setQueryText] = useState("");
    const [action, setAction] = useState("");
    const [page, setPage] = useState(0);
    useEffect(() => {
        const timer = setTimeout(() => { setQueryText(search); setPage(0); }, 300);
        return () => clearTimeout(timer);
    }, [search]);
    const query = useQuery({
        queryKey: ["classes", "history", classId, page, queryText, action],
        queryFn: ({ signal }) => clsApi.getHistory(classId, { page, size: 20, search: queryText, action: action || undefined }, signal),
        enabled: hasPermission("CLASS_READ"), retry: false,
    });
    if (!hasPermission("CLASS_READ")) return <p className="text-sm text-muted-foreground">Bạn không có quyền xem lịch sử lớp.</p>;
    return <section className="space-y-4 rounded-xl border p-4" aria-label="Lịch sử thay đổi lớp">
        <h3 className="font-semibold">Lịch sử thay đổi lớp học</h3>
        <div className="flex flex-wrap gap-3">
            <Input className="min-w-48 flex-1" aria-label="Tìm lịch sử" placeholder="Tìm người thực hiện hoặc giá trị thay đổi..."
                maxLength={100} value={search} onChange={event => setSearch(event.target.value)} />
            <NativeSelect className="w-auto" aria-label="Lọc hành động" value={action} onChange={event => { setAction(event.target.value); setPage(0); }}>
                <option value="">Tất cả hành động</option>
                {Object.entries(actions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </NativeSelect>
        </div>
        {query.isPending ? <p role="status">Đang tải lịch sử...</p>
            : query.isError ? <div role="alert">Không thể tải lịch sử lớp học. <Button variant="link" onClick={() => void query.refetch()}>Thử lại</Button></div>
            : !query.data?.content.length ? <p className="text-sm text-muted-foreground">Chưa có lịch sử phù hợp.</p>
            : <ol className="space-y-4 border-l-2 pl-4">{query.data.content.map(entry => {
                const changed = Object.keys(entry.after).filter(key => JSON.stringify(entry.before[key]) !== JSON.stringify(entry.after[key]));
                return <li key={entry.id} className="space-y-2 text-sm">
                    <p className="font-medium">{actions[entry.action] || "Cập nhật lớp"} · {entry.actor}</p>
                    <time className="text-xs text-muted-foreground" dateTime={entry.occurredAt}>{new Date(entry.occurredAt).toLocaleString("vi-VN")}</time>
                    {changed.length > 0 && <details><summary className="cursor-pointer text-blue-700 dark:text-blue-300">Xem thay đổi</summary>
                        <dl className="mt-2 grid gap-2 rounded-md bg-muted p-3">{changed.map(key => <div key={key}>
                            <dt className="font-medium">{fields[key] || key}</dt>
                            <dd className="break-words text-muted-foreground">{valueText(key, entry.before[key])} → {valueText(key, entry.after[key])}</dd>
                        </div>)}</dl>
                    </details>}
                </li>;
            })}</ol>}
        {query.data && <div className="flex items-center justify-end gap-3 text-sm">
            <span>{query.data.totalElements} sự kiện · Trang {page + 1}/{Math.max(1, query.data.totalPages)}</span>
            <Button variant="outline" size="sm" disabled={page === 0 || query.isFetching} onClick={() => setPage(page - 1)}>Trước</Button>
            <Button variant="outline" size="sm" disabled={page + 1 >= query.data.totalPages || query.isFetching} onClick={() => setPage(page + 1)}>Sau</Button>
        </div>}
    </section>;
}
