import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { clsApi } from "@/api/features/cls.api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePermissions } from "@/hooks/usePermissions";
import { approvalStatusLabels } from "./class-display";
import { classErrorMessage } from "../class-error";

export function ClassApprovalPanel({ classId }: { classId: number }) {
    const { hasPermission } = usePermissions();
    const canRead = hasPermission("CLASS_READ");
    const client = useQueryClient();
    const [reason, setReason] = useState("");
    const key = ["classes", "approval", classId] as const;
    const query = useQuery({
        queryKey: key, queryFn: ({ signal }) => clsApi.getApproval(classId, signal), enabled: canRead, retry: false,
    });
    const mutation = useMutation({
        mutationFn: (decision?: { attempt: number; approved: boolean; reason: string }) =>
            decision ? clsApi.decideApproval(classId, decision) : clsApi.requestApproval(classId),
        onSuccess: data => {
            client.setQueryData(key, data);
            void client.invalidateQueries({ queryKey: ["classes", "history", classId] });
            setReason("");
        },
    });
    const approval = query.data;
    if (!canRead) return null;

    return <section aria-label="Phê duyệt khai giảng" className="space-y-3 rounded-lg border bg-card p-4 text-sm">
        <h2 className="font-semibold">Phê duyệt khai giảng</h2>
        {query.isPending && <p role="status">Đang tải yêu cầu phê duyệt...</p>}
        {query.isError && <div role="alert">Không thể tải yêu cầu phê duyệt.{" "}
            <Button variant="link" onClick={() => void query.refetch()}>Thử lại</Button>
        </div>}
        {approval && <>
            {approval.status && <p className="font-medium">{approvalStatusLabels[approval.status]}</p>}
            {approval.message && <p className="text-muted-foreground">{approval.message}</p>}
            {approval.requestedAt && <p className="text-muted-foreground">
                Gửi lúc {new Date(approval.requestedAt).toLocaleString("vi-VN")}
            </p>}
            {approval.decidedAt && <p className="text-muted-foreground">
                Xử lý lúc {new Date(approval.decidedAt).toLocaleString("vi-VN")}. Xem người xử lý trong lịch sử lớp.
            </p>}
            {approval.reason && <p className="whitespace-pre-wrap break-words">Lý do: {approval.reason}</p>}
            {approval.canRequest && <Button size="sm" variant="outline" disabled={mutation.isPending}
                onClick={() => mutation.mutate(undefined)}>Gửi yêu cầu phê duyệt</Button>}
            {approval.canDecide && <form className="space-y-2" onSubmit={event => event.preventDefault()}>
                <Label htmlFor="approval-reason">Lý do xử lý</Label>
                <Textarea id="approval-reason" value={reason} onChange={event => setReason(event.target.value)}
                    maxLength={500} rows={2} disabled={mutation.isPending} />
                <div className="flex flex-wrap gap-2">
                    <Button size="sm" type="button" disabled={mutation.isPending || !reason.trim()}
                        onClick={() => mutation.mutate({ attempt: approval.attempt, approved: true, reason: reason.trim() })}>Phê duyệt</Button>
                    <Button size="sm" type="button" variant="outline" disabled={mutation.isPending || !reason.trim()}
                        onClick={() => mutation.mutate({ attempt: approval.attempt, approved: false, reason: reason.trim() })}>Từ chối</Button>
                </div>
            </form>}
        </>}
        {mutation.isPending && <p role="status">Đang xử lý yêu cầu...</p>}
        {mutation.isError && <p role="alert" className="text-destructive">{classErrorMessage(mutation.error)}</p>}
    </section>;
}
