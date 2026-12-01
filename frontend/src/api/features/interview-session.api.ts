import axiosInstance from "@/api/axios";
import type {
    CreateInterviewSessionRequest,
    InterviewBatchInviteResponseDTO,
    InterviewInvitationDTO,
    InterviewInviteEmailsRequest,
    InterviewInviteGroupRequest,
    InterviewInviteUsersRequest,
    InterviewJoinResolveDTO,
    InterviewJoinResponseDTO,
    InterviewParticipantDTO,
    InterviewRoomStateDTO,
    InterviewSessionDTO,
    InterviewSessionSummaryDTO,
    JoinInterviewByCodeRequest,
    UpdateInterviewSessionRequest,
} from "@/types/features/interview-session";

export const interviewSessionApi = {
    async createSession(
        payload: CreateInterviewSessionRequest,
    ): Promise<InterviewSessionDTO> {
        const res = await axiosInstance.post<InterviewSessionDTO>(
            "/interviews",
            payload,
        );
        return res.data;
    },

    async listTeachingSessions(): Promise<InterviewSessionSummaryDTO[]> {
        const res = await axiosInstance.get<InterviewSessionSummaryDTO[]>(
            "/interviews/teaching",
        );
        return res.data;
    },

    async listStudentSessions(): Promise<InterviewSessionSummaryDTO[]> {
        const res = await axiosInstance.get<InterviewSessionSummaryDTO[]>(
            "/interviews/student",
        );
        return res.data;
    },

    async resolveByCode(code: string): Promise<InterviewJoinResolveDTO> {
        const res = await axiosInstance.get<InterviewJoinResolveDTO>(
            "/interviews/resolve",
            { params: { code } },
        );
        return res.data;
    },

    async joinByCode(
        payload: JoinInterviewByCodeRequest,
    ): Promise<InterviewJoinResponseDTO> {
        const res = await axiosInstance.post<InterviewJoinResponseDTO>(
            "/interviews/join",
            payload,
        );
        return res.data;
    },

    async getSessionDetail(sessionId: number): Promise<InterviewSessionDTO> {
        const res = await axiosInstance.get<InterviewSessionDTO>(
            `/interviews/${sessionId}`,
        );
        return res.data;
    },

    async updateSession(
        sessionId: number,
        payload: UpdateInterviewSessionRequest,
    ): Promise<InterviewSessionDTO> {
        const res = await axiosInstance.put<InterviewSessionDTO>(
            `/interviews/${sessionId}`,
            payload,
        );
        return res.data;
    },

    async cancelSession(sessionId: number): Promise<InterviewSessionDTO> {
        const res = await axiosInstance.post<InterviewSessionDTO>(
            `/interviews/${sessionId}/cancel`,
        );
        return res.data;
    },

    async leaveSession(sessionId: number): Promise<void> {
        await axiosInstance.post(`/interviews/${sessionId}/leave`);
    },

    async getMyParticipation(sessionId: number): Promise<InterviewJoinResponseDTO> {
        const res = await axiosInstance.get<InterviewJoinResponseDTO>(
            `/interviews/${sessionId}/my-participation`,
        );
        return res.data;
    },

    // --- Phase D: Invitations ---

    async listSessionInvitations(sessionId: number): Promise<InterviewInvitationDTO[]> {
        const res = await axiosInstance.get<InterviewInvitationDTO[]>(
            `/interviews/${sessionId}/invitations`,
        );
        return res.data;
    },

    async inviteByEmails(
        sessionId: number,
        payload: InterviewInviteEmailsRequest,
    ): Promise<InterviewBatchInviteResponseDTO> {
        const res = await axiosInstance.post<InterviewBatchInviteResponseDTO>(
            `/interviews/${sessionId}/invitations/emails`,
            payload,
        );
        return res.data;
    },

    async inviteByUsers(
        sessionId: number,
        payload: InterviewInviteUsersRequest,
    ): Promise<InterviewBatchInviteResponseDTO> {
        const res = await axiosInstance.post<InterviewBatchInviteResponseDTO>(
            `/interviews/${sessionId}/invitations/users`,
            payload,
        );
        return res.data;
    },

    async inviteByCourse(
        sessionId: number,
        payload: InterviewInviteGroupRequest,
    ): Promise<InterviewBatchInviteResponseDTO> {
        const res = await axiosInstance.post<InterviewBatchInviteResponseDTO>(
            `/interviews/${sessionId}/invitations/course`,
            payload,
        );
        return res.data;
    },

    async inviteByDepartment(
        sessionId: number,
        payload: InterviewInviteGroupRequest,
    ): Promise<InterviewBatchInviteResponseDTO> {
        const res = await axiosInstance.post<InterviewBatchInviteResponseDTO>(
            `/interviews/${sessionId}/invitations/department`,
            payload,
        );
        return res.data;
    },

    async revokeInvitation(invitationId: number): Promise<InterviewInvitationDTO> {
        const res = await axiosInstance.patch<InterviewInvitationDTO>(
            `/interviews/invitations/${invitationId}/revoke`,
        );
        return res.data;
    },

    async resendInvitation(invitationId: number): Promise<InterviewInvitationDTO> {
        const res = await axiosInstance.post<InterviewInvitationDTO>(
            `/interviews/invitations/${invitationId}/resend`,
        );
        return res.data;
    },

    async listMyInvitations(): Promise<InterviewInvitationDTO[]> {
        const res = await axiosInstance.get<InterviewInvitationDTO[]>(
            "/interviews/invitations/my",
        );
        return res.data;
    },

    async acceptInvitation(invitationId: number): Promise<InterviewInvitationDTO> {
        const res = await axiosInstance.patch<InterviewInvitationDTO>(
            `/interviews/invitations/${invitationId}/accept`,
        );
        return res.data;
    },

    async rejectInvitation(invitationId: number): Promise<InterviewInvitationDTO> {
        const res = await axiosInstance.patch<InterviewInvitationDTO>(
            `/interviews/invitations/${invitationId}/reject`,
        );
        return res.data;
    },

    // --- Phase E: 1-1 Live Interview Room & Call Lifecycle ---

    async listParticipants(sessionId: number): Promise<InterviewParticipantDTO[]> {
        const res = await axiosInstance.get<InterviewParticipantDTO[]>(
            `/interviews/${sessionId}/participants`,
        );
        return res.data;
    },

    async getRoomState(sessionId: number): Promise<InterviewRoomStateDTO> {
        const res = await axiosInstance.get<InterviewRoomStateDTO>(
            `/interviews/${sessionId}/room-state`,
        );
        return res.data;
    },

    async callParticipant(
        sessionId: number,
        participantId: number,
    ): Promise<InterviewParticipantDTO> {
        const res = await axiosInstance.post<InterviewParticipantDTO>(
            `/interviews/${sessionId}/participants/${participantId}/call`,
        );
        return res.data;
    },

    async completeParticipant(
        sessionId: number,
        participantId: number,
    ): Promise<InterviewParticipantDTO> {
        const res = await axiosInstance.post<InterviewParticipantDTO>(
            `/interviews/${sessionId}/participants/${participantId}/complete`,
        );
        return res.data;
    },

    async endSession(sessionId: number): Promise<InterviewRoomStateDTO> {
        const res = await axiosInstance.post<InterviewRoomStateDTO>(
            `/interviews/${sessionId}/end`,
        );
        return res.data;
    },

    async enterLiveCall(sessionId: number): Promise<InterviewParticipantDTO> {
        const res = await axiosInstance.post<InterviewParticipantDTO>(
            `/interviews/${sessionId}/my-participation/enter-call`,
        );
        return res.data;
    },

    async leaveLiveCall(sessionId: number): Promise<InterviewParticipantDTO> {
        const res = await axiosInstance.post<InterviewParticipantDTO>(
            `/interviews/${sessionId}/my-participation/leave-call`,
        );
        return res.data;
    },
};
