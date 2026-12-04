import { interviewSessionApi, invitationApi } from "@/api";
import type { InvitationDTO } from "@/types";
import type { InterviewInvitationDTO } from "@/types/features/interview-session";
import { usePermissions } from "@/hooks/usePermissions";
import { STUDENT_ROLE, normalizeRole } from "@/utils/rbac.utils";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export const studentInvitationsQueryKey = ["student-invitations"] as const;
export const studentInterviewInvitationsQueryKey = ["student-interview-invitations"] as const;

const POLL_INTERVAL_MS = 30_000;

export function isInvitationPending(invitation: InvitationDTO, now: number = Date.now()): boolean {
    const isPendingStatus = invitation.status === "PENDING" || invitation.status === "SENT";
    if (!isPendingStatus) return false;

    if (!invitation.expiresAt) return true;

    const expiresAt = new Date(invitation.expiresAt).getTime();
    if (Number.isNaN(expiresAt)) return true;

    return expiresAt > now;
}

export function isInterviewInvitationPending(
    invitation: InterviewInvitationDTO,
    now: number = Date.now(),
): boolean {
    if (invitation.status !== "PENDING") return false;
    if (!invitation.expiresAt) return true;
    const expiresAt = new Date(invitation.expiresAt).getTime();
    if (Number.isNaN(expiresAt)) return true;
    return expiresAt > now;
}

export function usePendingInvitations() {
    const { activeRole } = usePermissions();
    const isStudent = normalizeRole(activeRole) === STUDENT_ROLE;

    const query = useQuery<InvitationDTO[]>({
        queryKey: studentInvitationsQueryKey,
        queryFn: invitationApi.getMyInvitations,
        enabled: isStudent,
        refetchInterval: POLL_INTERVAL_MS,
        staleTime: POLL_INTERVAL_MS / 2,
    });

    const interviewQuery = useQuery<InterviewInvitationDTO[]>({
        queryKey: studentInterviewInvitationsQueryKey,
        queryFn: interviewSessionApi.listMyInvitations,
        enabled: isStudent,
        refetchInterval: POLL_INTERVAL_MS,
        staleTime: POLL_INTERVAL_MS / 2,
        retry: false,
    });

    const invitations = useMemo(() => query.data ?? [], [query.data]);
    const pending = useMemo(
        () => invitations.filter((invitation) => isInvitationPending(invitation)),
        [invitations],
    );

    const interviewInvitations = useMemo(
        () => interviewQuery.data ?? [],
        [interviewQuery.data],
    );
    const pendingInterviews = useMemo(
        () =>
            interviewInvitations.filter((invitation) =>
                isInterviewInvitationPending(invitation),
            ),
        [interviewInvitations],
    );

    return {
        pending,
        pendingInterviews,
        count: pending.length + pendingInterviews.length,
        isLoading: query.isLoading || interviewQuery.isLoading,
        isError: query.isError,
    };
}
