import { useState } from "react";
import { History } from "lucide-react";
import { cn } from "@/lib/utils";
import { AuditHistoryExplorer } from "@/components/audit/AuditHistoryExplorer";

interface AuditHistoryButtonProps {
  /** Audit entity type, e.g. "EXAM", "USER". */
  entityType: string;
  /** Set it to open the history of one record, leave it out for the whole object type. */
  entityId?: string | number | null;
  /** Text next to the icon. Pass "" for an icon-only button. */
  label?: string;
  className?: string;
  title?: string;
}

/**
 * Reusable entry to the audit history. Any feature can drop it into a toolbar or a row action:
 *   <AuditHistoryButton entityType="EXAM" entityId={exam.id} label="" />
 * The page header (PageHistoryButton) uses the same component for the whole object type.
 */
export function AuditHistoryButton({
  entityType,
  entityId = null,
  label = "Audit history",
  className,
  title,
}: AuditHistoryButtonProps) {
  const [open, setOpen] = useState(false);
  const id = entityId === null || entityId === undefined ? null : String(entityId);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        title={title ?? (id ? `Change history of this ${entityType} record` : `Change history of ${entityType}`)}
        aria-label={label || "Audit history"}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground/80 shadow-sm transition hover:bg-muted",
          !label && "w-9 justify-center px-0",
          className,
        )}
      >
        <History className="h-4 w-4" />
        {label && <span className="hidden sm:inline">{label}</span>}
      </button>

      {open && (
        <AuditHistoryExplorer
          initialScope={{ entityType, entityId: id }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export default AuditHistoryButton;
