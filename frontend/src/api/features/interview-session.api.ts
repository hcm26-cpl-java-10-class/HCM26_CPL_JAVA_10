import axiosInstance from "@/api/axios";
import type {
    CreateInterviewSessionRequest,
    EvaluateInterviewQuestionRequest,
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
    InterviewSessionQuestionDTO,
    InterviewSessionQuestionInput,
    InterviewSessionSummaryDTO,
    JoinInterviewByCodeRequest,
    ParticipantEvaluationSummaryDTO,
    InterviewRoomMessageDTO,
    SaveInterviewAnswerRequest,
    SaveOverallEvaluationRequest,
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

    async archiveSession(sessionId: number): Promise<InterviewSessionDTO> {
        const res = await axiosInstance.post<InterviewSessionDTO>(
            `/interviews/${sessionId}/archive`,
        );
        return res.data;
    },

    async unarchiveSession(sessionId: number): Promise<InterviewSessionDTO> {
        const res = await axiosInstance.post<InterviewSessionDTO>(
            `/interviews/${sessionId}/unarchive`,
        );
        return res.data;
    },

    async deleteSession(sessionId: number): Promise<void> {
        await axiosInstance.delete(`/interviews/${sessionId}`);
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

    // --- Group Call & Phase F/G (Q&A, Grading, Teacher Feedback) ---

    async callAllWaiting(sessionId: number): Promise<InterviewParticipantDTO[]> {
        const res = await axiosInstance.post<InterviewParticipantDTO[]>(
            `/interviews/${sessionId}/participants/call-all`,
        );
        return res.data;
    },

    async listSessionQuestions(sessionId: number): Promise<InterviewSessionQuestionDTO[]> {
        const res = await axiosInstance.get<InterviewSessionQuestionDTO[]>(
            `/interviews/${sessionId}/questions`,
        );
        return res.data;
    },

    async addSessionQuestion(
        sessionId: number,
        payload: InterviewSessionQuestionInput,
    ): Promise<InterviewSessionQuestionDTO> {
        const res = await axiosInstance.post<InterviewSessionQuestionDTO>(
            `/interviews/${sessionId}/questions`,
            payload,
        );
        return res.data;
    },

    async setActiveQuestion(
        sessionId: number,
        questionId: number | null,
    ): Promise<{ activeQuestionId?: number }> {
        const res = await axiosInstance.post<{ activeQuestionId?: number }>(
            `/interviews/${sessionId}/active-question`,
            { questionId },
        );
        return res.data;
    },

    async setPushedQuestions(
        sessionId: number,
        questionIds: number[],
    ): Promise<{ pushedQuestionIds: number[]; activeQuestionId?: number | null }> {
        const res = await axiosInstance.post<{
            pushedQuestionIds: number[];
            activeQuestionId?: number | null;
        }>(`/interviews/${sessionId}/pushed-questions`, { questionIds });
        return res.data;
    },

    async getParticipantEvaluations(
        sessionId: number,
        participantId: number,
    ): Promise<ParticipantEvaluationSummaryDTO> {
        const res = await axiosInstance.get<ParticipantEvaluationSummaryDTO>(
            `/interviews/${sessionId}/participants/${participantId}/evaluations`,
        );
        return res.data;
    },

    async evaluateQuestion(
        sessionId: number,
        participantId: number,
        questionId: number,
        payload: EvaluateInterviewQuestionRequest,
    ): Promise<ParticipantEvaluationSummaryDTO> {
        const res = await axiosInstance.put<ParticipantEvaluationSummaryDTO>(
            `/interviews/${sessionId}/participants/${participantId}/questions/${questionId}/evaluate`,
            payload,
        );
        return res.data;
    },

    async saveOverallEvaluation(
        sessionId: number,
        participantId: number,
        payload: SaveOverallEvaluationRequest,
    ): Promise<ParticipantEvaluationSummaryDTO> {
        const res = await axiosInstance.put<ParticipantEvaluationSummaryDTO>(
            `/interviews/${sessionId}/participants/${participantId}/summary-evaluation`,
            payload,
        );
        return res.data;
    },

    async getMyQa(sessionId: number): Promise<ParticipantEvaluationSummaryDTO> {
        const res = await axiosInstance.get<ParticipantEvaluationSummaryDTO>(
            `/interviews/${sessionId}/my-qa`,
        );
        return res.data;
    },

    async saveMyAnswer(
        sessionId: number,
        questionId: number,
        payload: SaveInterviewAnswerRequest,
    ): Promise<ParticipantEvaluationSummaryDTO> {
        const res = await axiosInstance.put<ParticipantEvaluationSummaryDTO>(
            `/interviews/${sessionId}/my-answers/${questionId}`,
            payload,
        );
        return res.data;
    },

    async listRoomMessages(sessionId: number): Promise<InterviewRoomMessageDTO[]> {
        const res = await axiosInstance.get<InterviewRoomMessageDTO[]>(
            `/interviews/${sessionId}/messages`,
        );
        return res.data;
    },

    async sendRoomMessage(
        sessionId: number,
        messageText: string,
    ): Promise<InterviewRoomMessageDTO> {
        const res = await axiosInstance.post<InterviewRoomMessageDTO>(
            `/interviews/${sessionId}/messages`,
            { messageText },
        );
        return res.data;
    },
};
