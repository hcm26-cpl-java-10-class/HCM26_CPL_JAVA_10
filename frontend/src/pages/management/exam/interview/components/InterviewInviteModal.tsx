import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
    Ban,
    Building2,
    GraduationCap,
    LoaderCircle,
    Mail,
    RefreshCw,
    Search,
    Send,
    Users,
    X,
} from "lucide-react";
import { toast } from "sonner";

import {
    courseApi,
    departmentApi,
    interviewSessionApi,
    invitationApi,
    userApi,
} from "@/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
    InterviewBatchInviteResponseDTO,
    InterviewInvitationStatus,
} from "@/types/features/interview-session";
import { getErrorMessage } from "../../examConfig";
import { INVITATION_STATUS_LABEL } from "./interviewSessionUtils";

interface InterviewInviteModalProps {
    sessionId: number | null;
    sessionTitle: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ACTIVE_INVITATION_STATUSES = new Set<InterviewInvitationStatus>([
    "PENDING",
    "ACCEPTED",
    "COMPLETED",
]);

function toLocalDateTimeString(value: string): string | undefined {
    const trimmed = value.trim();
    if (!trimmed) return undefined;
    return trimmed.length === 16 ? `${trimmed}:00` : trimmed;
}

export function InterviewInviteModal({
    sessionId,
    sessionTitle,
    open,
    onOpenChange,
}: InterviewInviteModalProps) {
    const queryClient = useQueryClient();

    const [note, setNote] = useState("");
    const [expiresAt, setExpiresAt] = useState("");
    const [batchResult, setBatchResult] = useState<InterviewBatchInviteResponseDTO | null>(null);

    // Tab 1: By Email
    const [emailsRaw, setEmailsRaw] = useState("");

    // Tab 2: By User
    const [userSearch, setUserSearch] = useState("");
    const [selectedUsers, setSelectedUsers] = useState<
        Map<number, { id: number; name: string; email: string }>
    >(new Map());

    // Tab 3: By Course
    const [selectedCourseId, setSelectedCourseId] = useState<string>("");
    const [courseSearch, setCourseSearch] = useState("");
    const [selectedCourseUserIds, setSelectedCourseUserIds] = useState<Set<number>>(new Set());

    // Tab 4: By Department
    const [selectedDepartmentId, setSelectedDepartmentId] = useState<string>("");
    const [deptSearch, setDeptSearch] = useState("");
    const [selectedDeptUserIds, setSelectedDeptUserIds] = useState<Set<number>>(new Set());

    const invitationsQuery = useQuery({
        queryKey: ["interview-session-invitations", sessionId],
        queryFn: () => interviewSessionApi.listSessionInvitations(sessionId!),
        enabled: open && sessionId != null,
    });

    const coursesQuery = useQuery({
        queryKey: ["interview-invite-courses"],
        queryFn: async () => (await courseApi.getPage({ page: 0, size: 100, sort: "name,asc" })).content ?? [],
        enabled: open,
        staleTime: 5 * 60 * 1000,
    });

    const courseStudentsQuery = useQuery({
        queryKey: ["interview-invite-course-students", selectedCourseId],
        queryFn: () => invitationApi.getCourseStudents(Number(selectedCourseId)),
        enabled: open && Boolean(selectedCourseId),
        retry: false,
    });

    const departmentsQuery = useQuery({
        queryKey: ["interview-invite-departments"],
        queryFn: async () => (await departmentApi.getPage({ page: 0, size: 100, sort: "name,asc" })).content ?? [],
        enabled: open,
        staleTime: 5 * 60 * 1000,
    });

    const departmentMembersQuery = useQuery({
        queryKey: ["interview-invite-department-members", selectedDepartmentId],
        queryFn: () => departmentApi.getAllMembers(Number(selectedDepartmentId)),
        enabled: open && Boolean(selectedDepartmentId),
        retry: false,
    });

    const userSearchQuery = useQuery({
        queryKey: ["interview-invite-user-search", userSearch.trim()],
        queryFn: () =>
            userApi.getPage(
                { page: 0, size: 20, sort: "firstName,asc" },
                userSearch.trim(),
            ),
        enabled: open && userSearch.trim().length >= 2,
    });

    const activeInvitedStudentIds = useMemo(() => {
        const ids = new Set<number>();
        for (const inv of invitationsQuery.data ?? []) {
            if (inv.studentId != null && ACTIVE_INVITATION_STATUSES.has(inv.status)) {
                ids.add(inv.studentId);
            }
        }
        return ids;
    }, [invitationsQuery.data]);

    const parsedEmails = useMemo(() => {
        const tokens = emailsRaw
            .split(/[\n,;]+/)
            .map((t) => t.trim().toLowerCase())
            .filter(Boolean);
        const valid: string[] = [];
        const invalid: string[] = [];
        const seen = new Set<string>();
        for (const token of tokens) {
            if (seen.has(token)) continue;
            seen.add(token);
            if (EMAIL_REGEX.test(token)) valid.push(token);
            else invalid.push(token);
        }
        return { valid, invalid };
    }, [emailsRaw]);

    const onInviteSuccess = (res: InterviewBatchInviteResponseDTO) => {
        setBatchResult(res);
        void queryClient.invalidateQueries({ queryKey: ["interview-session-invitations", sessionId] });
        void queryClient.invalidateQueries({ queryKey: ["interview-sessions-teaching"] });
        toast.success(
            `Invited ${res.invitedCount}, skipped ${res.skippedCount}`
                + (res.notRegisteredCount ? `, ${res.notRegisteredCount} unregistered` : "")
                + (res.failedCount ? `, ${res.failedCount} failed` : ""),
        );
    };

    const inviteEmailsMutation = useMutation({
        mutationFn: () =>
            interviewSessionApi.inviteByEmails(sessionId!, {
                emails: parsedEmails.valid,
                note: note.trim() || undefined,
                expiresAt: toLocalDateTimeString(expiresAt),
            }),
        onSuccess: (res) => {
            onInviteSuccess(res);
            if (res.invitedCount > 0 && res.notRegisteredCount === 0 && res.failedCount === 0) {
                setEmailsRaw("");
            }
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to send email invitations")),
    });

    const inviteUsersMutation = useMutation({
        mutationFn: () =>
            interviewSessionApi.inviteByUsers(sessionId!, {
                userIds: Array.from(selectedUsers.keys()),
                note: note.trim() || undefined,
                expiresAt: toLocalDateTimeString(expiresAt),
            }),
        onSuccess: (res) => {
            onInviteSuccess(res);
            setSelectedUsers(new Map());
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to invite selected users")),
    });

    const inviteCourseMutation = useMutation({
        mutationFn: () =>
            interviewSessionApi.inviteByCourse(sessionId!, {
                targetId: Number(selectedCourseId),
                userIds: Array.from(selectedCourseUserIds),
                note: note.trim() || undefined,
                expiresAt: toLocalDateTimeString(expiresAt),
            }),
        onSuccess: (res) => {
            onInviteSuccess(res);
            setSelectedCourseUserIds(new Set());
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to invite course students")),
    });

    const inviteDeptMutation = useMutation({
        mutationFn: () =>
            interviewSessionApi.inviteByDepartment(sessionId!, {
                targetId: Number(selectedDepartmentId),
                userIds: Array.from(selectedDeptUserIds),
                note: note.trim() || undefined,
                expiresAt: toLocalDateTimeString(expiresAt),
            }),
        onSuccess: (res) => {
            onInviteSuccess(res);
            setSelectedDeptUserIds(new Set());
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to invite department students")),
    });

    const resendMutation = useMutation({
        mutationFn: (invitationId: number) => interviewSessionApi.resendInvitation(invitationId),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["interview-session-invitations", sessionId] });
            toast.success("Invitation resent");
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to resend invitation")),
    });

    const revokeMutation = useMutation({
        mutationFn: (invitationId: number) =>
            interviewSessionApi.revokeInvitation(invitationId),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ["interview-session-invitations", sessionId] });
            void queryClient.invalidateQueries({ queryKey: ["interview-sessions-teaching"] });
            toast.success("Invitation revoked");
        },
        onError: (err) => toast.error(getErrorMessage(err, "Failed to revoke invitation")),
    });

    const filteredCourseStudents = useMemo(() => {
        const list = courseStudentsQuery.data ?? [];
        const q = courseSearch.trim().toLowerCase();
        if (!q) return list;
        return list.filter(
            (s) =>
                (s.fullName ?? "").toLowerCase().includes(q) ||
                (s.email ?? "").toLowerCase().includes(q),
        );
    }, [courseStudentsQuery.data, courseSearch]);

    const filteredDeptMembers = useMemo(() => {
        const list = departmentMembersQuery.data ?? [];
        const q = deptSearch.trim().toLowerCase();
        if (!q) return list;
        return list.filter(
            (m) =>
                `${m.firstName ?? ""} ${m.lastName ?? ""}`.toLowerCase().includes(q) ||
                (m.email ?? "").toLowerCase().includes(q),
        );
    }, [departmentMembersQuery.data, deptSearch]);

    const selectableCourseStudents = useMemo(
        () => filteredCourseStudents.filter((s) => !activeInvitedStudentIds.has(s.id)),
        [filteredCourseStudents, activeInvitedStudentIds],
    );

    const selectableDeptMembers = useMemo(
        () => filteredDeptMembers.filter((m) => !activeInvitedStudentIds.has(m.id)),
        [filteredDeptMembers, activeInvitedStudentIds],
    );

    const handleClose = (nextOpen: boolean) => {
        if (!nextOpen) {
            setBatchResult(null);
        }
        onOpenChange(nextOpen);
    };

    const anyPending =
        inviteEmailsMutation.isPending ||
        inviteUsersMutation.isPending ||
        inviteCourseMutation.isPending ||
        inviteDeptMutation.isPending;

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="flex max-h-[90vh] max-w-6xl flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
                <DialogHeader className="shrink-0 border-b px-6 py-4">
                    <DialogTitle>Invite Candidates to Live Interview</DialogTitle>
                    <DialogDescription>
                        {sessionTitle} — Invites only registered active students via dedicated interview invitations.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
                    <div className="grid gap-3 rounded-lg border bg-muted/20 p-3 sm:grid-cols-2">
                        <div className="space-y-1">
                            <Label htmlFor="inv-note" className="text-xs">
                                Note for candidates (optional)
                            </Label>
                            <Input
                                id="inv-note"
                                className="h-9 text-xs"
                                placeholder="e.g. Please join 5 minutes before your slot..."
                                maxLength={500}
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                            />
                        </div>
                        <div className="space-y-1">
                            <Label htmlFor="inv-expires" className="text-xs">
                                Invitation expires at (optional)
                            </Label>
                            <Input
                                id="inv-expires"
                                type="datetime-local"
                                className="h-9 text-xs"
                                value={expiresAt}
                                onChange={(e) => setExpiresAt(e.target.value)}
                            />
                        </div>
                    </div>

                    <Tabs defaultValue="emails">
                        <TabsList className="grid w-full grid-cols-5">
                            <TabsTrigger value="emails" className="gap-1.5 text-xs">
                                <Mail className="size-3.5" />
                                By Email
                            </TabsTrigger>
                            <TabsTrigger value="users" className="gap-1.5 text-xs">
                                <Users className="size-3.5" />
                                By User
                            </TabsTrigger>
                            <TabsTrigger value="course" className="gap-1.5 text-xs">
                                <GraduationCap className="size-3.5" />
                                By Course
                            </TabsTrigger>
                            <TabsTrigger value="department" className="gap-1.5 text-xs">
                                <Building2 className="size-3.5" />
                                By Department
                            </TabsTrigger>
                            <TabsTrigger value="list" className="gap-1.5 text-xs">
                                Invited ({invitationsQuery.data?.length ?? 0})
                            </TabsTrigger>
                        </TabsList>

                        {/* 1. By Email */}
                        <TabsContent value="emails" className="mt-4 space-y-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="invite-emails-input">
                                    Paste or type student emails (separated by newline, comma, or semicolon)
                                </Label>
                                <textarea
                                    id="invite-emails-input"
                                    className="min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    placeholder={"student1@example.com\nstudent2@example.com"}
                                    value={emailsRaw}
                                    onChange={(e) => setEmailsRaw(e.target.value)}
                                />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                                    <span>Valid emails: {parsedEmails.valid.length}</span>
                                    {parsedEmails.invalid.length > 0 && (
                                        <>
                                            <span className="text-destructive">
                                                Invalid ({parsedEmails.invalid.length}): {parsedEmails.invalid.join(", ")}
                                            </span>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-6 px-2 text-[11px]"
                                                onClick={() => setEmailsRaw(parsedEmails.valid.join("\n"))}
                                            >
                                                Remove invalid
                                            </Button>
                                        </>
                                    )}
                                </div>
                                <Button
                                    type="button"
                                    disabled={parsedEmails.valid.length === 0 || anyPending}
                                    onClick={() => inviteEmailsMutation.mutate()}
                                >
                                    <Send className="mr-1.5 size-3.5" />
                                    {inviteEmailsMutation.isPending ? "Sending..." : `Invite ${parsedEmails.valid.length} Email(s)`}
                                </Button>
                            </div>
                        </TabsContent>

                        {/* 2. By User */}
                        <TabsContent value="users" className="mt-4 space-y-3">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    className="pl-9"
                                    placeholder="Type at least 2 characters (name or email) to search students..."
                                    value={userSearch}
                                    onChange={(e) => setUserSearch(e.target.value)}
                                />
                            </div>

                            {userSearchQuery.isLoading && (
                                <p className="text-xs text-muted-foreground">Searching users...</p>
                            )}

                            {userSearchQuery.data?.content && userSearchQuery.data.content.length > 0 && (
                                <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">
                                    {userSearchQuery.data.content.map((u) => {
                                        const userId = u.id;
                                        if (userId == null) return null;
                                        const alreadyActive = activeInvitedStudentIds.has(userId);
                                        const checked = selectedUsers.has(userId);
                                        const name = `${u.firstName} ${u.lastName ?? ""}`.trim();
                                        return (
                                            <div
                                                key={userId}
                                                className="flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs hover:bg-muted/50"
                                            >
                                                <label className="flex flex-1 cursor-pointer items-center gap-2">
                                                    <Checkbox
                                                        checked={checked || alreadyActive}
                                                        disabled={alreadyActive}
                                                        onCheckedChange={() => {
                                                            setSelectedUsers((prev) => {
                                                                const next = new Map(prev);
                                                                if (next.has(userId)) next.delete(userId);
                                                                else next.set(userId, { id: userId, name, email: u.email ?? "" });
                                                                return next;
                                                            });
                                                        }}
                                                    />
                                                    <span className="font-medium">{name || u.email}</span>
                                                    <span className="text-muted-foreground">({u.email})</span>
                                                </label>
                                                {alreadyActive && (
                                                    <Badge variant="secondary" className="text-[10px]">
                                                        Already invited
                                                    </Badge>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {selectedUsers.size > 0 && (
                                <div className="flex flex-wrap gap-1.5 rounded-md border bg-muted/30 p-2">
                                    {Array.from(selectedUsers.values()).map((u) => (
                                        <span
                                            key={u.id}
                                            className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-0.5 text-[11px] text-white dark:bg-slate-100 dark:text-slate-900"
                                        >
                                            {u.name || u.email}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setSelectedUsers((prev) => {
                                                        const next = new Map(prev);
                                                        next.delete(u.id);
                                                        return next;
                                                    })
                                                }
                                            >
                                                <X className="size-3" />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}

                            <div className="flex justify-end">
                                <Button
                                    type="button"
                                    disabled={selectedUsers.size === 0 || anyPending}
                                    onClick={() => inviteUsersMutation.mutate()}
                                >
                                    <Send className="mr-1.5 size-3.5" />
                                    {inviteUsersMutation.isPending ? "Sending..." : `Invite ${selectedUsers.size} Selected`}
                                </Button>
                            </div>
                        </TabsContent>

                        {/* 3. By Course */}
                        <TabsContent value="course" className="mt-4 space-y-3">
                            <div className="grid gap-2 sm:grid-cols-2">
                                <select
                                    aria-label="Select course"
                                    className="h-9 rounded-md border border-input bg-background px-3 text-xs outline-none"
                                    value={selectedCourseId}
                                    onChange={(e) => {
                                        setSelectedCourseId(e.target.value);
                                        setSelectedCourseUserIds(new Set());
                                    }}
                                >
                                    <option value="">-- Select a Course --</option>
                                    {(coursesQuery.data ?? []).map((c) => (
                                        <option key={c.id} value={String(c.id)}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                                <Input
                                    className="h-9 text-xs"
                                    placeholder="Filter students..."
                                    value={courseSearch}
                                    onChange={(e) => setCourseSearch(e.target.value)}
                                    disabled={!selectedCourseId}
                                />
                            </div>

                            {selectedCourseId && (
                                <>
                                    <div className="max-h-56 overflow-y-auto rounded-md border">
                                        {courseStudentsQuery.isLoading ? (
                                            <p className="p-6 text-center text-xs text-muted-foreground">
                                                Loading enrolled students...
                                            </p>
                                        ) : filteredCourseStudents.length === 0 ? (
                                            <p className="p-6 text-center text-xs text-muted-foreground">
                                                No active enrolled students found in this course.
                                            </p>
                                        ) : (
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead className="w-10">
                                                            <Checkbox
                                                                checked={
                                                                    selectableCourseStudents.length > 0 &&
                                                                    selectableCourseStudents.every((s) =>
                                                                        selectedCourseUserIds.has(s.id),
                                                                    )
                                                                }
                                                                onCheckedChange={() => {
                                                                    const allChecked = selectableCourseStudents.every((s) =>
                                                                        selectedCourseUserIds.has(s.id),
                                                                    );
                                                                    setSelectedCourseUserIds((prev) => {
                                                                        const next = new Set(prev);
                                                                        selectableCourseStudents.forEach((s) =>
                                                                            allChecked ? next.delete(s.id) : next.add(s.id),
                                                                        );
                                                                        return next;
                                                                    });
                                                                }}
                                                            />
                                                        </TableHead>
                                                        <TableHead>Student</TableHead>
                                                        <TableHead className="w-32">Status</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {filteredCourseStudents.map((s) => {
                                                        const invited = activeInvitedStudentIds.has(s.id);
                                                        return (
                                                            <TableRow key={s.id}>
                                                                <TableCell>
                                                                    <Checkbox
                                                                        checked={selectedCourseUserIds.has(s.id)}
                                                                        disabled={invited}
                                                                        onCheckedChange={() =>
                                                                            setSelectedCourseUserIds((prev) => {
                                                                                const next = new Set(prev);
                                                                                if (next.has(s.id)) next.delete(s.id);
                                                                                else next.add(s.id);
                                                                                return next;
                                                                            })
                                                                        }
                                                                    />
                                                                </TableCell>
                                                                <TableCell>
                                                                    <p className="text-xs font-medium">{s.fullName || s.email}</p>
                                                                    <p className="text-[11px] text-muted-foreground">{s.email}</p>
                                                                </TableCell>
                                                                <TableCell>
                                                                    <Badge variant={invited ? "secondary" : "outline"}>
                                                                        {invited ? "Invited" : "Eligible"}
                                                                    </Badge>
                                                                </TableCell>
                                                            </TableRow>
                                                        );
                                                    })}
                                                </TableBody>
                                            </Table>
                                        )}
                                    </div>
                                    <div className="flex justify-end">
                                        <Button
                                            type="button"
                                            disabled={selectedCourseUserIds.size === 0 || anyPending}
                                            onClick={() => inviteCourseMutation.mutate()}
                                        >
                                            <Send className="mr-1.5 size-3.5" />
                                            Invite {selectedCourseUserIds.size} Course Student(s)
                                        </Button>
                                    </div>
                                </>
                            )}
                        </TabsContent>

                        {/* 4. By Department */}
                        <TabsContent value="department" className="mt-4 space-y-3">
                            <div className="grid gap-2 sm:grid-cols-2">
                                <select
                                    aria-label="Select department"
                                    className="h-9 rounded-md border border-input bg-background px-3 text-xs outline-none"
                                    value={selectedDepartmentId}
                                    onChange={(e) => {
                                        setSelectedDepartmentId(e.target.value);
                                        setSelectedDeptUserIds(new Set());
                                    }}
                                >
                                    <option value="">-- Select a Department --</option>
                                    {(departmentsQuery.data ?? []).map((d) => (
                                        <option key={d.id} value={String(d.id)}>
                                            {d.name}
                                        </option>
                                    ))}
                                </select>
                                <Input
                                    className="h-9 text-xs"
                                    placeholder="Filter members..."
                                    value={deptSearch}
                                    onChange={(e) => setDeptSearch(e.target.value)}
                                    disabled={!selectedDepartmentId}
                                />
                            </div>

                            {selectedDepartmentId && (
                                <>
                                    <div className="max-h-56 overflow-y-auto rounded-md border">
                                        {departmentMembersQuery.isLoading ? (
                                            <p className="p-6 text-center text-xs text-muted-foreground">
                                                Loading department members...
                                            </p>
                                        ) : filteredDeptMembers.length === 0 ? (
                                            <p className="p-6 text-center text-xs text-muted-foreground">
                                                No active students found in this department.
                                            </p>
                                        ) : (
                                            <Table>
                                                <TableHeader>
                                                    <TableRow>
                                                        <TableHead className="w-10">
                                                            <Checkbox
                                                                checked={
                                                                    selectableDeptMembers.length > 0 &&
                                                                    selectableDeptMembers.every((m) =>
                                                                        selectedDeptUserIds.has(m.id),
                                                                    )
                                                                }
                                                                onCheckedChange={() => {
                                                                    const allChecked = selectableDeptMembers.every((m) =>
                                                                        selectedDeptUserIds.has(m.id),
                                                                    );
                                                                    setSelectedDeptUserIds((prev) => {
                                                                        const next = new Set(prev);
                                                                        selectableDeptMembers.forEach((m) =>
                                                                            allChecked ? next.delete(m.id) : next.add(m.id),
                                                                        );
                                                                        return next;
                                                                    });
                                                                }}
                                                            />
                                                        </TableHead>
                                                        <TableHead>Student</TableHead>
                                                        <TableHead className="w-32">Status</TableHead>
                                                    </TableRow>
                                                </TableHeader>
                                                <TableBody>
                                                    {filteredDeptMembers.map((m) => {
                                                        const invited = activeInvitedStudentIds.has(m.id);
                                                        const name = `${m.firstName ?? ""} ${m.lastName ?? ""}`.trim();
                                                        return (
                                                            <TableRow key={m.id}>
                                                                <TableCell>
                                                                    <Checkbox
                                                                        checked={selectedDeptUserIds.has(m.id)}
                                                                        disabled={invited}
                                                                        onCheckedChange={() =>
                                                                            setSelectedDeptUserIds((prev) => {
                                                                                const next = new Set(prev);
                                                                                if (next.has(m.id)) next.delete(m.id);
                                                                                else next.add(m.id);
                                                                                return next;
                                                                            })
                                                                        }
                                                                    />
                                                                </TableCell>
                                                                <TableCell>
                                                                    <p className="text-xs font-medium">{name || m.email}</p>
                                                                    <p className="text-[11px] text-muted-foreground">{m.email}</p>
                                                                </TableCell>
                                                                <TableCell>
                                                                    <Badge variant={invited ? "secondary" : "outline"}>
                                                                        {invited ? "Invited" : "Eligible"}
                                                                    </Badge>
                                                                </TableCell>
                                                            </TableRow>
                                                        );
                                                    })}
                                                </TableBody>
                                            </Table>
                                        )}
                                    </div>
                                    <div className="flex justify-end">
                                        <Button
                                            type="button"
                                            disabled={selectedDeptUserIds.size === 0 || anyPending}
                                            onClick={() => inviteDeptMutation.mutate()}
                                        >
                                            <Send className="mr-1.5 size-3.5" />
                                            Invite {selectedDeptUserIds.size} Department Student(s)
                                        </Button>
                                    </div>
                                </>
                            )}
                        </TabsContent>

                        {/* 5. Invited List */}
                        <TabsContent value="list" className="mt-4">
                            {invitationsQuery.isLoading ? (
                                <p className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                                    <LoaderCircle className="size-4 animate-spin" />
                                    Loading invitations...
                                </p>
                            ) : (invitationsQuery.data ?? []).length === 0 ? (
                                <p className="rounded-md border border-dashed py-8 text-center text-xs text-muted-foreground">
                                    No invitations sent for this interview yet.
                                </p>
                            ) : (
                                <div className="max-h-72 overflow-y-auto rounded-md border">
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Student</TableHead>
                                                <TableHead>Source</TableHead>
                                                <TableHead>Status</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {(invitationsQuery.data ?? []).map((inv) => {
                                                const canResend =
                                                    inv.status === "PENDING" || inv.status === "ACCEPTED";
                                                const canRevoke =
                                                    inv.status !== "REVOKED" && inv.status !== "COMPLETED";
                                                return (
                                                    <TableRow key={inv.id}>
                                                        <TableCell>
                                                            <p className="text-xs font-medium">{inv.studentName || inv.studentEmail}</p>
                                                            <p className="text-[11px] text-muted-foreground">{inv.studentEmail}</p>
                                                        </TableCell>
                                                        <TableCell className="text-xs text-muted-foreground">
                                                            {inv.invitationSource}
                                                        </TableCell>
                                                        <TableCell>
                                                            <Badge variant="outline">
                                                                {INVITATION_STATUS_LABEL[inv.status]}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell className="space-x-1 text-right">
                                                            {canResend && (
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-7 px-2 text-[11px]"
                                                                    disabled={resendMutation.isPending}
                                                                    onClick={() => resendMutation.mutate(inv.id)}
                                                                >
                                                                    <RefreshCw className="mr-1 size-3" />
                                                                    Resend
                                                                </Button>
                                                            )}
                                                            {canRevoke && (
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    className="h-7 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                                                                    disabled={revokeMutation.isPending}
                                                                    onClick={() => revokeMutation.mutate(inv.id)}
                                                                >
                                                                    <Ban className="mr-1 size-3" />
                                                                    Revoke
                                                                </Button>
                                                            )}
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </TableBody>
                                    </Table>
                                </div>
                            )}
                        </TabsContent>
                    </Tabs>

                    {/* Batch Result Breakdown */}
                    {batchResult && (
                        <div className="space-y-2 rounded-lg border bg-card p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <span className="font-semibold">
                                    Invitation Result ({batchResult.totalRequested} processed)
                                </span>
                                <div className="flex flex-wrap gap-2">
                                    <Badge variant="default">Invited: {batchResult.invitedCount}</Badge>
                                    <Badge variant="secondary">Skipped: {batchResult.skippedCount}</Badge>
                                    {batchResult.notRegisteredCount > 0 && (
                                        <Badge variant="outline">
                                            Unregistered: {batchResult.notRegisteredCount}
                                        </Badge>
                                    )}
                                    {batchResult.failedCount > 0 && (
                                        <Badge variant="destructive">Failed: {batchResult.failedCount}</Badge>
                                    )}
                                </div>
                            </div>
                            <div className="max-h-40 overflow-y-auto rounded border">
                                <Table>
                                    <TableBody>
                                        {batchResult.items.map((item, idx) => (
                                            <TableRow key={`${item.email ?? item.userId ?? idx}-${idx}`}>
                                                <TableCell className="text-xs font-medium">
                                                    {item.email ?? item.fullName ?? `User #${item.userId}`}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline" className="text-[10px]">
                                                        {item.status}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground">
                                                    {item.reason}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="shrink-0 border-t px-6 py-3.5">
                    <Button type="button" variant="outline" onClick={() => handleClose(false)}>
                        Close
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
