import axiosInstance from "@/api/axios";

/** Number of attempts (of the current teacher's exams) with essay / coding answers that are not graded yet. */
export const pendingGradingApi = {
    async count(): Promise<number> {
        const response = await axiosInstance.get<{ count: number }>("/exams/pending-grading-count");
        return response.data.count ?? 0;
    },
};
