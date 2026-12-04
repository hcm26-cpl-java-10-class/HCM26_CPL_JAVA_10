import { useExternalTrainers } from "@/hooks/useExternalLookups";
import type { SessionDTO } from "@/types/features/demo/session";
import { trainerLabel } from "@/utils/session.utils";
import { useInternalSessionTrainers } from "./useInternalSessionTrainers";

export function SessionTrainerLabel({ session }: { session: SessionDTO }) {
    const isInternal = session.contextSource === "INTERNAL";
    const isExternal = session.contextSource === "EXTERNAL";
    const internal = useInternalSessionTrainers(isInternal && !!session.trainerId);
    const external = useExternalTrainers(isExternal && !!session.trainerId);
    return trainerLabel(isInternal ? internal.data : isExternal ? external.data : undefined, session.trainerId);
}
