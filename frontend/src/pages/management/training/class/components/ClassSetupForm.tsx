import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { classSetupApi, classSetupKey, type AssignmentInput, type MainAssignment } from "@/api/features/class-setup.api";
import { clsApi } from "@/api/features/cls.api";
import { useClasses } from "@/hooks/useClasses";
import { usePermissions } from "@/hooks/usePermissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/common/NativeSelect";
import { ApiErrorState } from "@/components/common/ApiErrorState";
import { ClassModal } from "./ClassModal";
import { readinessLabels } from "./class-display";
import { classReadinessKey } from "@/hooks/useClassInsights";
import { classErrorMessage as errorMessage } from "../class-error";
export function ClassSetupForm({ classId }: { classId: number }) {
    const { hasPermission } = usePermissions();
    const client = useQueryClient();
    const canRead = ["CLASS_READ", "PROGRAM_READ", "ASSIGNMENT_READ"].every(hasPermission);
    const query = useQuery({ queryKey: classSetupKey(classId), queryFn: () => classSetupApi.get(classId), enabled: canRead, retry: false });
    const programs = useQuery({ queryKey: ["class-setup", "active-programs"], queryFn: classSetupApi.activePrograms, enabled: canRead, retry: false });
    const trainers = useQuery({ queryKey: ["class-setup", "verified-trainers", "INTERNAL"], queryFn: classSetupApi.verifiedTrainers, enabled: canRead, retry: false, staleTime: 0 });
    const profile = useClasses({ classId, enabled: canRead });
    const readiness = useQuery({ queryKey: classReadinessKey(classId), queryFn: () => clsApi.getReadiness(classId), enabled: canRead, retry: false });
    const [programId, setProgramId] = useState("");
    const [editingId, setEditingId] = useState<number | null>(null);
    const [subjectId, setSubjectId] = useState("");
    const [trainerId, setTrainerId] = useState("");
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [editingProfile, setEditingProfile] = useState(false);
    const [notice, setNotice] = useState("");
    const [validation, setValidation] = useState("");
    const data = query.data;
    useEffect(() => {
        if (!data) return;
        setProgramId(data.programLink ? String(data.programLink.programId) : "");
        setEditingId(null); setSubjectId(""); setTrainerId(""); setFrom(data.startDate); setTo(data.endDate);
        setValidation("");
    }, [data]);
    const refresh = async () => {
        await Promise.all([
            client.invalidateQueries({ queryKey: ["classes"] }),
            client.invalidateQueries({ queryKey: classSetupKey(classId) }),
        ]);
    };
    const link = useMutation({ mutationFn: () => classSetupApi.link(classId, Number(programId)),
        onSuccess: async () => { setNotice("Đã lưu liên kết chương trình và cập nhật điều kiện khai giảng."); await refresh(); },
    });
    const assignment = useMutation({ mutationFn: (input: AssignmentInput) => editingId == null
        ? classSetupApi.createAssignment(classId, input) : classSetupApi.updateAssignment(classId, editingId, input),
        onSuccess: async () => { setNotice("Đã lưu phân công chính và cập nhật điều kiện khai giảng."); await refresh(); },
    });
    if (!canRead) return <ApiErrorState locale="vi" error={undefined} kind="forbidden" resource="thiết lập lớp học" />;
    if (query.isPending) return <p role="status">Đang tải thiết lập lớp học…</p>;
    if (query.isError) return <ApiErrorState locale="vi" error={query.error} resource="thiết lập lớp học" onRetry={() => void query.refetch()} />;
    if (!data) return null;
    const selected = programs.data?.find(p => p.id === Number(programId));
    const matches = selected && [selected.code, selected.name].some(value => value.trim().toLowerCase() === data.savedProgram?.trim().toLowerCase());
    const eligible = data.subjects.filter(subject => subject.eligible);
    const busy = link.isPending || assignment.isPending;
    const canAssign = hasPermission(editingId == null ? "ASSIGNMENT_CREATE" : "ASSIGNMENT_UPDATE");
    const linkValid = !!data.programLink && data.programLink.active && data.programLink.status === "ACTIVE" && data.programLink.matchesClassProgram;
    const selectedTrainer = trainers.data?.find(t => t.id === Number(trainerId));
    const matchesMaster = !!selectedTrainer && data.masterTrainerId === selectedTrainer.id;
    const submitAssignment = (event: FormEvent) => {
        event.preventDefault(); setNotice(""); setValidation("");
        if (!from || from > data.startDate || (to && (to < data.endDate || to < from))) {
            setValidation("Phân công chính phải bao phủ thời gian đào tạo. Có thể để trống ngày kết thúc nếu phân công không thời hạn."); return;
        }
        if (!eligible.some(s => s.id === Number(subjectId)) || !trainers.data?.some(t => t.id === Number(trainerId))) {
            setValidation("Chọn môn học hợp lệ và giảng viên đã xác minh đang hoạt động."); return;
        }
        assignment.mutate({ classId, programSubjectId: Number(subjectId), trainerId: Number(trainerId), trainerSource: "INTERNAL", role: "MAIN", effectiveFrom: from, effectiveTo: to || null });
    };
    const edit = (item: MainAssignment) => {
        setEditingId(item.id); setSubjectId(String(item.programSubjectId)); setTrainerId(item.trainerSource === "INTERNAL" ? String(item.trainerId) : "");
        setFrom(item.effectiveFrom); setTo(item.effectiveTo || ""); setNotice(""); setValidation(""); assignment.reset();
    };
    return <div className="space-y-6">
        <div className="space-y-1 text-sm">
            <p><strong>{data.classCode}</strong> · Mã nội bộ của lớp {data.classId}</p>
            <p>Thời gian đào tạo: {data.startDate} – {data.endDate}. Chương trình đã lưu: <strong>{data.savedProgram}</strong>. Giảng viên chính: <strong>{data.masterTrainer || "Chưa chọn"}</strong>.</p>
            <p className="text-muted-foreground">Chọn chương trình hoặc giảng viên tại đây chỉ cập nhật liên kết và phân công.</p>
            {profile.data && hasPermission("CLASS_UPDATE") && <Button type="button" variant="outline" size="sm" onClick={() => setEditingProfile(true)} disabled={busy}>Xem lại thông tin lớp</Button>}
            {profile.isError && <p role="alert">Không thể tải thông tin lớp. {errorMessage(profile.error)}</p>}
        </div>
        {notice && <p role="status">{notice}</p>}
        <section aria-label="Điều kiện khai giảng theo dữ liệu đã lưu" className="space-y-2 rounded-md border p-3 text-sm">
            <h3 className="font-semibold">Điều kiện khai giảng</h3>
            {readiness.isPending ? <p role="status">Đang kiểm tra điều kiện khai giảng…</p> : readiness.isError
                ? <ApiErrorState locale="vi" error={readiness.error} resource="điều kiện khai giảng" onRetry={() => void readiness.refetch()} />
                : readiness.data && <><p>{readiness.data.ready}/{readiness.data.checks.length} điều kiện sẵn sàng, {readiness.data.unknown} chưa xác minh, {readiness.data.blocked || 0} không thể kiểm tra.</p>
                    <ul>{readiness.data.checks.map(c => <li key={c.key}>{c.label}: {readinessLabels[c.status]} — {c.reason}</li>)}</ul></>}
        </section>
        <form className="space-y-3 rounded-md border p-4" onSubmit={event => { event.preventDefault(); setNotice(""); link.mutate(); }}>
            <h3 className="font-semibold">Liên kết chương trình đào tạo</h3>
            <p className="text-sm">Chương trình đã liên kết: {data.programLink ? `${data.programLink.code} · phiên bản ${data.programLink.version} · ${data.programLink.status === "ACTIVE" ? "Đang hoạt động" : "Ngừng hoạt động"}` : "Chưa liên kết"}</p>
            {programs.isError && <ApiErrorState locale="vi" error={programs.error} resource="chương trình đào tạo" onRetry={() => void programs.refetch()} />}
            <Label htmlFor={`setup-program-${classId}`}>Chương trình đang hoạt động</Label>
            <NativeSelect id={`setup-program-${classId}`} value={programId} onChange={e => { setProgramId(e.target.value); link.reset(); }} disabled={!hasPermission("CLASS_UPDATE") || busy || !programs.data} required>
                <option value="">Chọn chương trình đang hoạt động</option>
                {programs.data?.map(p => <option key={p.id} value={p.id}>{p.code} · {p.name} · v{p.version}</option>)}
            </NativeSelect>
            {programs.data?.length === 0 && <p role="alert">Chưa có chương trình đang hoạt động. Hãy thiết lập chương trình và môn học trước.</p>}
            {selected && !matches && <p role="alert">Chương trình đã lưu “{data.savedProgram}” không khớp “{selected.code}”. Vui lòng kiểm tra và cập nhật thông tin lớp trước.</p>}
            {data.programLink && !linkValid && <p role="alert">Chương trình liên kết đã ngừng hoạt động hoặc không khớp thông tin lớp. Vui lòng kiểm tra trước khi phân công.</p>}
            {link.isError && <p role="alert">{errorMessage(link.error)}</p>}
            <Button type="submit" disabled={!hasPermission("CLASS_UPDATE") || !selected || !matches || busy}>Lưu liên kết chương trình</Button>
        </form>
        <section className="space-y-3 rounded-md border p-4" aria-label="Môn học và phân công">
            <h3 className="font-semibold">Môn học của chương trình</h3>
            {data.subjects.length ? <ul className="list-disc pl-5 text-sm">{data.subjects.map(s => <li key={s.id}>{s.code} — {s.name}{!s.eligible && " (ngừng hoạt động)"}</li>)}</ul>
                : <p className="text-sm">Chưa có môn học liên kết. Hãy lưu liên kết chương trình hợp lệ trước.</p>}
            <h3 className="font-semibold">Phân công giảng viên chính</h3>
            {trainers.isPending ? <p role="status">Đang tải danh mục giảng viên…</p>
                : trainers.isError ? <div role="alert" className="space-y-2"><p>Không thể xác minh danh mục giảng viên. {errorMessage(trainers.error)}</p><Button variant="outline" type="button" onClick={() => void trainers.refetch()}>Tải lại danh mục giảng viên</Button></div>
                : trainers.data?.length === 0 && <p role="alert">Không có giảng viên đang hoạt động đủ điều kiện.</p>}
            <p className="text-sm text-muted-foreground">Chọn đúng giảng viên nội bộ đã lưu trong thông tin lớp. Phân công phải kéo dài từ {data.startDate} đến {data.endDate}.</p>
            {selectedTrainer && !matchesMaster && <p role="alert">Giảng viên đã chọn không khớp giảng viên chính trong thông tin lớp.</p>}
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={submitAssignment}>
                <div className="space-y-1"><Label htmlFor={`setup-subject-${classId}`}>Môn học của chương trình</Label>
                    <NativeSelect id={`setup-subject-${classId}`} value={subjectId} onChange={e => setSubjectId(e.target.value)} required disabled={!linkValid || !canAssign || busy}>
                        <option value="">Chọn môn học</option>{eligible.map(s => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
                    </NativeSelect></div>
                <div className="space-y-1"><Label htmlFor={`setup-trainer-${classId}`}>Giảng viên đã xác minh</Label>
                    <NativeSelect id={`setup-trainer-${classId}`} value={trainerId} onChange={e => setTrainerId(e.target.value)} required disabled={!canAssign || busy || trainers.isError || !trainers.data?.length}>
                        <option value="">Chọn giảng viên đã xác minh</option>{trainers.data?.map(t => <option key={t.id} value={t.id}>{t.name} ({t.email})</option>)}
                    </NativeSelect></div>
                <div className="space-y-1"><Label htmlFor={`setup-from-${classId}`}>Hiệu lực từ</Label><Input id={`setup-from-${classId}`} type="date" value={from} onChange={e => setFrom(e.target.value)} required disabled={!canAssign || busy} /></div>
                <div className="space-y-1"><Label htmlFor={`setup-to-${classId}`}>Hiệu lực đến (để trống nếu không thời hạn)</Label><Input id={`setup-to-${classId}`} type="date" value={to} onChange={e => setTo(e.target.value)} disabled={!canAssign || busy} /></div>
                <p className="text-sm">Vai trò: Giảng viên chính{editingId != null && ` · Đang chỉnh sửa phân công ${editingId}`}</p>
                <div className="flex gap-2"><Button type="submit" disabled={!canAssign || !linkValid || !subjectId || !trainerId || !matchesMaster || trainers.isError || !trainers.data?.length || busy}>{editingId == null ? "Tạo phân công chính" : "Cập nhật phân công chính"}</Button>
                    {editingId != null && <Button type="button" variant="outline" disabled={busy} onClick={() => { setEditingId(null); setSubjectId(""); setTrainerId(""); setFrom(data.startDate); setTo(data.endDate); assignment.reset(); }}>Hủy chỉnh sửa</Button>}</div>
            </form>
            {(validation || assignment.isError) && <p role="alert">{validation || errorMessage(assignment.error)}</p>}
            <ul className="space-y-2 text-sm" aria-label="Phân công đã lưu">{data.assignments.map(a => <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
                <span>{a.subjectCode} · {a.role === "MAIN" ? "Giảng viên chính" : "Trợ giảng"} · Mã giảng viên {a.trainerId} ({a.trainerSource === "INTERNAL" ? "Nội bộ" : "Bên ngoài"}) · {a.effectiveFrom} – {a.effectiveTo || "Không thời hạn"}</span>
                {a.role === "MAIN" && hasPermission("ASSIGNMENT_UPDATE") && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => edit(a)}>Sửa phân công {a.id}</Button>}
            </li>)}</ul>
        </section>
        {editingProfile && profile.data && <ClassModal open onOpenChange={setEditingProfile} classItem={profile.data} onSuccess={() => void refresh()} />}
    </div>;
}
