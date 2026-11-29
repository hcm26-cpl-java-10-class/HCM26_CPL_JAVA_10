import type { AxiosResponse } from "axios";
import axiosInstance from "../axios";

// ======================== TYPES ========================

export type ClassStatus =
    | "planning"
    | "assigned"
    | "active"
    | "completed"
    | "closed"
    | "cancelled"
    | string;

export interface TrainingClass {
    isActive?: boolean;
    traineeSource?: "internal";
    hasSchedule?: boolean;
    id: number;
    code: string;
    name: string;
    status: ClassStatus;
    startDate: string;
    endDate: string;
    plannedSize: number;
    site?: string;
    traineeType?: string;
    program: string;
    classAdmin: string;
    classAdminId?: number | null;
    masterTrainer: string;
    masterTrainerId?: number | null;
    deliveryType?: string;
    formatType?: string;
    skills?: string;
    location?: string;
    // Optional compatibility fields with FAMS / ExternalClass interfaces
    programId?: number;
    trainingProgram?: string;
    enrolledTrainees?: number;
    subjectType?: string;
    plannedRevenue?: string;
    scope?: string;
    supplierPartner?: string;
    keyProgram?: string;
    globalSe?: string;
    jobRecommendation?: string;
}

export type TrainingClassDTO = TrainingClass;

export interface ClassPage {
    content: TrainingClass[];
    totalElements: number;
    totalPages: number;
    number: number;
    size: number;
    programs: string[];
}

export interface ClassStatistics {
    totalClasses: number;
    inProgress: number;
    upcomingClasses: number;
    completedClasses: number;
    asOf: string;
    upcomingThrough: string;
    timezone: string;
}

export interface ClassReadiness {
    classId: number;
    checks: Array<{ key: string; label: string; status: "READY" | "NOT_READY" | "UNKNOWN" | "BLOCKED"; reason: string; target: string; action?: string }>;
    ready: number;
    notReady: number;
    unknown: number;
    blocked?: number;
    verified: number;
    enrolledTrainees: number;
    evaluatedAt: string;
    daysUntilStart?: number;
    alertThreshold?: number | null;
}

export interface ClassReadinessAlert {
    classId: number;
    code: string;
    startDate: string;
    daysUntilStart: number;
    threshold: number;
    readiness: ClassReadiness;
}

export interface ClassHistoryEntry {
    id: number;
    action: string;
    actorId: number | null;
    actor: string;
    occurredAt: string;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
}
export interface ClassHistoryPage {
    content: ClassHistoryEntry[];
    number: number;
    totalPages: number;
    totalElements: number;
}

export interface ClassOpeningApproval {
    enabled: boolean;
    canRequest: boolean;
    canDecide: boolean;
    message: string | null;
    status: "REQUESTED" | "APPROVED" | "REJECTED" | null;
    attempt: number;
    requestedBy: number | null;
    requestedAt: string | null;
    decidedBy: number | null;
    decidedAt: string | null;
    reason: string | null;
}

export interface ClassFilterParams {
    active?: boolean;
    page?: number;
    size?: number;
    search?: string;
    status?: string;
    program?: string;
    from?: string;
    to?: string;
    sort?: string;
    direction?: "asc" | "desc";
}

export interface CreateTrainingClassInput {
    code: string;
    name: string;
    status: string;
    startDate: string;
    endDate: string;
    plannedSize: number;
    site?: string;
    traineeType?: string;
    program: string;
    classAdmin: string;
    classAdminId?: number | null;
    masterTrainer: string;
    masterTrainerId?: number | null;
    deliveryType?: string;
    formatType?: string;
    skills?: string;
    location?: string;
}

export type UpdateTrainingClassInput = Partial<CreateTrainingClassInput>;

export interface ClassCodeContext {
    site: string;
    startDate: string;
    traineeType: string;
    programId: number;
}

// ======================== API CLIENT ========================

/**
 * Internal Training Class API Client.
 * Connects directly to Spring Boot backend endpoints:
 *   - GET    /classes
 *   - GET    /classes/{id}
 *   - POST   /classes
 *   - POST   /classes/import
 *   - PUT    /classes/{id}
 *   - DELETE /classes/{id}
 * Note: axiosInstance baseURL already includes '/api', so paths do not repeat '/api'.
 */
export const clsApi = {
    getApproval: async (id: number, signal?: AbortSignal): Promise<ClassOpeningApproval> =>
        (await axiosInstance.get<ClassOpeningApproval>(`/classes/${id}/approval`, { signal })).data,
    requestApproval: async (id: number): Promise<ClassOpeningApproval> =>
        (await axiosInstance.post<ClassOpeningApproval>(`/classes/${id}/approval/request`)).data,
    decideApproval: async (id: number, decision: { attempt: number; approved: boolean; reason: string }): Promise<ClassOpeningApproval> =>
        (await axiosInstance.post<ClassOpeningApproval>(`/classes/${id}/approval/decision`, decision)).data,
    restore: async (id: number): Promise<TrainingClass> => (await axiosInstance.post<TrainingClass>(`/classes/${id}/restore`)).data,
    getHistory: async (id: number, params: { page: number; size: number; search: string; action?: string }, signal?: AbortSignal): Promise<ClassHistoryPage> =>
        (await axiosInstance.get<ClassHistoryPage>(`/classes/${id}/history`, { params, signal })).data,
    getReadinessAlerts: async (): Promise<ClassReadinessAlert[]> => (await axiosInstance.get<ClassReadinessAlert[]>("/classes/readiness-alerts")).data,
    suggestClassCode: async (context: ClassCodeContext, signal?: AbortSignal): Promise<{ code: string }> =>
        (await axiosInstance.get<{ code: string }>("/classes/code-suggestion", { params: context, signal })).data,
    getAllClasses: async (params?: ClassFilterParams | string, signal?: AbortSignal): Promise<TrainingClass[]> => {
        const filters = typeof params === "string" ? { status: params } : params ?? { status: "all" };
        const firstPage = { size: 100, ...filters };
        const result: TrainingClass[] = [];
        let totalPages = 1;
        for (let page = 0; page < totalPages; page++) {
            const { data } = await clsApi.getClasses(page === 0 ? firstPage : { ...firstPage, page }, signal);
            if (Array.isArray(data)) return result.concat(data);
            result.push(...(data.content ?? []));
            totalPages = Number.isSafeInteger(data.totalPages) ? data.totalPages : 1;
        }
        return result;
    },
    getReadiness: async (id: number): Promise<ClassReadiness> => (await axiosInstance.get<ClassReadiness>(`/classes/${id}/readiness`)).data,
    getStatistics: async (): Promise<ClassStatistics> => (await axiosInstance.get<ClassStatistics>("/classes/stats")).data,
    /**
     * GET /classes
     * Fetch paginated and filtered classes.
     * Can receive a params object or a status string (e.g. "all", "active").
     */
    getClasses: async (
        params?: ClassFilterParams | string, signal?: AbortSignal
    ): Promise<AxiosResponse<ClassPage | TrainingClass[]>> => {
        const queryParams = typeof params === "string" ? { status: params } : params ?? {};

        return axiosInstance.get<ClassPage | TrainingClass[]>("/classes", {
            params: queryParams,
            signal,
        });
    },

    /**
     * GET /classes/{id}
     * Fetch a single class by ID (numeric ID or class code resolution).
     */
    getClassById: async (
        id: number | string, signal?: AbortSignal
    ): Promise<AxiosResponse<TrainingClass>> => {
        const raw = String(id).trim();
        const isNumericId = /^[1-9]\d*$/.test(raw);

        if (!isNumericId) {
            for (let page = 0; ; page++) {
                const response = await clsApi.getClasses({ status: "all", search: raw, size: 100, page }, signal);
                const items = Array.isArray(response.data) ? response.data : response.data.content;
                const matched = items.find(item =>
                    (item.code ?? "").toLowerCase() === raw.toLowerCase() ||
                    (item.name ?? "").toLowerCase() === raw.toLowerCase());
                if (matched) return axiosInstance.get<TrainingClass>(`/classes/${matched.id}`, { signal });
                if (Array.isArray(response.data)) break;
                const { totalPages } = response.data;
                if (!Number.isSafeInteger(totalPages) || page + 1 >= totalPages) break;
            }
        }

        return axiosInstance.get<TrainingClass>(`/classes/${encodeURIComponent(raw)}`, { signal });
    },

    /**
     * POST /classes
     * Create a new training class (initial status must be 'planning').
     */
    createClass: async (
        data: CreateTrainingClassInput,
        codeOptions?: { autoGenerateCode: true; programId: number }
    ): Promise<AxiosResponse<TrainingClass>> => {
        return codeOptions ? axiosInstance.post<TrainingClass>("/classes", data, { params: codeOptions })
            : axiosInstance.post<TrainingClass>("/classes", data);
    },

    /**
     * POST /classes/import
     * Batch import multiple training classes (up to 500 classes).
     */
    importClasses: async (
        data: CreateTrainingClassInput[]
    ): Promise<AxiosResponse<TrainingClass[]>> => {
        return axiosInstance.post<TrainingClass[]>("/classes/import", data);
    },

    /**
     * PUT /classes/{id}
     * Update an existing training class.
     */
    updateClass: async (
        id: number | string,
        data: UpdateTrainingClassInput
    ): Promise<AxiosResponse<TrainingClass>> => {
        return axiosInstance.put<TrainingClass>(`/classes/${id}`, data);
    },

    /**
     * DELETE /classes/{id}
     * Soft-deactivate an unstarted class.
     */
    deleteClass: async (
        id: number | string
    ): Promise<AxiosResponse<void>> => {
        return axiosInstance.delete<void>(`/classes/${id}`);
    },

    // Convenience aliases
    getById: (id: number | string) => clsApi.getClassById(id),
    getAll: (params?: ClassFilterParams | string) => clsApi.getClasses(params),
    create: (data: CreateTrainingClassInput) => clsApi.createClass(data),
    update: (id: number | string, data: UpdateTrainingClassInput) => clsApi.updateClass(id, data),
    delete: (id: number | string) => clsApi.deleteClass(id),
};

export const classApi = clsApi;
export default clsApi;
