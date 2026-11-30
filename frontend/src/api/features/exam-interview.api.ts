import axiosInstance from "@/api/axios";

export type InterviewQuestionStatus =
    | "PENDING"
    | "ASKING"
    | "COMPLETED"
    | "SKIPPED";

export interface InterviewAttemptSummaryDTO {
    attemptId: number;
    examId: number;
    studentId: number | null;
    studentName: string;
    studentEmail: string;
    status: string;
    startedAt: string | null;
    finalScore: number | null;
    interviewQuestionCount: number;
}

export interface InterviewQuestionDTO {
    id: number;
    examId: number;
    attemptId: number;
    sourceQuestionId: number | null;
    questionText: string;
    questionType: string;
    topic: string | null;
    askedOrder: number;
    maxScore: number;
    score: number | null;
    status: InterviewQuestionStatus;
    interviewerNote: string | null;
    createdAt: string;
}

export interface CreateInterviewQuestionRequest {
    sourceQuestionId?: number;
    questionText?: string;
    questionType?: string;
    topic?: string;
    maxScore?: number;
}

export interface UpdateInterviewQuestionRequest {
    questionText?: string;
    maxScore?: number;
    score?: number;
    status?: InterviewQuestionStatus;
    interviewerNote?: string;
}

export interface StudentInterviewQuestionDTO {
    id: number;
    examId: number;
    attemptId: number;
    questionText: string;
    questionType: string;
    topic: string | null;
    askedOrder: number;
    status: InterviewQuestionStatus;
    createdAt: string;
}

export interface StudentInterviewSessionDTO {
    examId: number;
    examTitle: string;
    attemptId: number;
    attemptStatus: string;
    activeQuestion: StudentInterviewQuestionDTO | null;
    questions: StudentInterviewQuestionDTO[];
}

export const examInterviewApi = {
    async listAttempts(examId: number): Promise<InterviewAttemptSummaryDTO[]> {
        const res = await axiosInstance.get<InterviewAttemptSummaryDTO[]>(
            `/exams/${examId}/interview/attempts`,
        );
        return res.data;
    },

    async listQuestions(
        examId: number,
        attemptId: number,
    ): Promise<InterviewQuestionDTO[]> {
        const res = await axiosInstance.get<InterviewQuestionDTO[]>(
            `/exams/${examId}/interview/attempts/${attemptId}/questions`,
        );
        return res.data;
    },

    async addQuestion(
        examId: number,
        attemptId: number,
        payload: CreateInterviewQuestionRequest,
    ): Promise<InterviewQuestionDTO> {
        const res = await axiosInstance.post<InterviewQuestionDTO>(
            `/exams/${examId}/interview/attempts/${attemptId}/questions`,
            payload,
        );
        return res.data;
    },

    async updateQuestion(
        examId: number,
        attemptId: number,
        questionId: number,
        payload: UpdateInterviewQuestionRequest,
    ): Promise<InterviewQuestionDTO> {
        const res = await axiosInstance.put<InterviewQuestionDTO>(
            `/exams/${examId}/interview/attempts/${attemptId}/questions/${questionId}`,
            payload,
        );
        return res.data;
    },

    async deleteQuestion(
        examId: number,
        attemptId: number,
        questionId: number,
    ): Promise<void> {
        await axiosInstance.delete(
            `/exams/${examId}/interview/attempts/${attemptId}/questions/${questionId}`,
        );
    },

    async getStudentCurrent(examId: number): Promise<StudentInterviewSessionDTO> {
        const res = await axiosInstance.get<StudentInterviewSessionDTO>(
            `/exams/${examId}/interview/student/current`,
        );
        return res.data;
    },
};
