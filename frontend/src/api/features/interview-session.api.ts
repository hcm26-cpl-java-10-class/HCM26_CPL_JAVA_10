import axiosInstance from "@/api/axios";
import type {
    CreateInterviewSessionRequest,
    InterviewJoinResolveDTO,
    InterviewJoinResponseDTO,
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
};
