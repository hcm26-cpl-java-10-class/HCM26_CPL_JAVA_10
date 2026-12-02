import { useQuery } from "@tanstack/react-query";
import { classSetupApi } from "@/api/features/class-setup.api";

export function useInternalSessionTrainers(enabled: boolean) {
    return useQuery({
        queryKey: ["class-setup", "verified-trainers", "INTERNAL"],
        queryFn: classSetupApi.verifiedTrainers,
        enabled,
        staleTime: 60_000,
        retry: false,
    });
}
