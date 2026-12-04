import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import {
    clsApi,
    type ClassFilterParams,
} from "@/api/features/cls.api";
import type { ExternalClass } from "@/types";

export interface UseClassesDetailOptions {
    classId: string | number;
    enabled?: boolean;
}

export interface UseClassesListOptions {
    classId?: undefined;
    enabled?: boolean;
    params?: ClassFilterParams | string;
}

export function useClasses(options: UseClassesDetailOptions): UseQueryResult<ExternalClass, Error>;
export function useClasses(options?: UseClassesListOptions): UseQueryResult<ExternalClass[], Error>;
export function useClasses(
    options?: { classId?: string | number; enabled?: boolean; params?: ClassFilterParams | string }
): UseQueryResult<any, Error> {
    const { classId, enabled = true, params } = options || {};
    const hasClassId = classId !== undefined && classId !== null && String(classId).trim().length > 0;

    return useQuery({
        queryKey: hasClassId ? ["classes", String(classId)] : ["classes", params ?? "all"],
        queryFn: async ({ signal }) => {
            if (hasClassId) {
                return (await clsApi.getClassById(classId, signal)).data;
            }

            if (typeof params === "object" && params.page != null) {
                const { data } = await clsApi.getClasses(params, signal);
                return Array.isArray(data) ? data : data.content;
            }
            return clsApi.getAllClasses(params, signal);
        },
        enabled: enabled && (!classId || String(classId).trim().length > 0),
        staleTime: 60_000,
    });
}

export default useClasses;
