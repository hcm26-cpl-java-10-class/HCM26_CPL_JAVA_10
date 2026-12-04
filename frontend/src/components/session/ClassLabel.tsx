import { Link } from "react-router-dom";
import { useClasses } from "@/hooks/useClasses";
import { useExternalClass, useExternalClasses } from "@/hooks/useExternalLookups";
import type { SessionContextSource, SessionDTO } from "@/types/features/demo/session";
import { cn } from "@/lib/utils";
import { classTitle } from "@/utils/class.utils";

interface ClassLabelProps {
    classId?: number | null;
    contextSource?: SessionContextSource | null;
    /** Renders the label as a link to the class details page. */
    asLink?: boolean;
    /** Also show the class name after its code. */
    showName?: boolean;
    className?: string;
}

/** Resolve internal session class IDs through TrainingClass; never use shared-directory identities. */
export function ClassLabel({ classId, contextSource, asLink = false, showName = false, className }: ClassLabelProps) {
    const isInternal = contextSource === "INTERNAL";
    const isExternal = contextSource === "EXTERNAL";
    const internal = useClasses({ classId: classId ?? "", enabled: classId != null && isInternal });
    const external = useExternalClass(isExternal && classId != null ? String(classId) : undefined);
    const data = isInternal ? internal.data : isExternal ? external.data : undefined;

    if (classId == null) {
        return <span className="text-muted-foreground">—</span>;
    }

    const title = data ? classTitle(data) : `Class #${classId}`;
    const name = showName && data?.code && data.name ? ` · ${data.name}` : "";

    if (!asLink || !isInternal) {
        return <span className={className}>{`${title}${name}`}</span>;
    }

    return (
        <Link to={`/classes/${classId}`} className={cn("font-medium text-blue-800 hover:underline dark:text-blue-300", className)}>
            {`${title}${name}`}
        </Link>
    );
}

export function SessionClassCell({ session }: { session: SessionDTO }) {
    const isInternal = session.contextSource === "INTERNAL";
    const isExternal = session.contextSource === "EXTERNAL";
    const internal = useClasses({ enabled: isInternal });
    const external = useExternalClasses(isExternal);
    const data = isInternal ? internal.data : isExternal ? external.data : undefined;
    const item = data?.find(item => item.id === session.classId);
    return item ? classTitle(item) : session.classId ?? "—";
}
