import { useState, type ReactNode } from "react";
import { Filter, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";

export interface AuditFilterOption {
    label: string;
    value: string;
}

interface AuditFilterPopoverProps {
    filters: Record<string, unknown>;
    onChange: (
        updater: (previous: Record<string, unknown>) => Record<string, unknown>,
    ) => void;
    actionOptions: AuditFilterOption[];
    entityTypeOptions: AuditFilterOption[];
}

const FIELD_CLASS =
    "h-9 w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20";

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted-foreground">
                {label}
            </span>
            {children}
        </label>
    );
}

/**
 * Audit-specific filter popover. The shared datatable FilterPopover is left untouched because other
 * pages use it; this one has "All ..." placeholders, a compact two-column layout and a footer.
 */
export function AuditFilterPopover({
    filters,
    onChange,
    actionOptions,
    entityTypeOptions,
}: AuditFilterPopoverProps) {
    const [open, setOpen] = useState(false);

    const activeCount = Object.values(filters).filter(
        (value) => value !== undefined && value !== "",
    ).length;

    const setFilter = (name: string, value: string) =>
        onChange((previous) => {
            const next = { ...previous };

            if (value) {
                next[name] = value;
            } else {
                delete next[name];
            }

            return next;
        });

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button variant="outline" className="h-9 gap-1.5">
                    <Filter size={14} />
                    Filters
                    {activeCount > 0 && (
                        <Badge className="ml-0.5 h-5 min-w-5 rounded-full px-1.5 text-xs">
                            {activeCount}
                        </Badge>
                    )}
                </Button>
            </PopoverTrigger>

            <PopoverContent
                align="start"
                sideOffset={8}
                collisionPadding={16}
                className="w-[26rem] max-w-[calc(100vw-2rem)] p-0"
            >
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <span className="text-sm font-semibold text-foreground">
                        Filter audit records
                    </span>

                    <button
                        type="button"
                        aria-label="Close filters"
                        onClick={() => setOpen(false)}
                        className="rounded-md p-1 text-muted-foreground transition hover:bg-muted hover:text-foreground"
                    >
                        <X size={16} />
                    </button>
                </div>

                <div className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-2">
                    <Field label="Action">
                        <select
                            value={String(filters.action ?? "")}
                            onChange={(event) => setFilter("action", event.target.value)}
                            className={FIELD_CLASS}
                        >
                            <option value="">All actions</option>
                            {actionOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </Field>

                    <Field label="Result">
                        <select
                            value={String(filters.result ?? "")}
                            onChange={(event) => setFilter("result", event.target.value)}
                            className={FIELD_CLASS}
                        >
                            <option value="">Any result</option>
                            <option value="SUCCESS">Success</option>
                            <option value="FAILURE">Failure</option>
                        </select>
                    </Field>

                    <Field label="Object type">
                        <select
                            value={String(filters.entityType ?? "")}
                            onChange={(event) => setFilter("entityType", event.target.value)}
                            className={FIELD_CLASS}
                        >
                            <option value="">All object types</option>
                            {entityTypeOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </Field>

                    <Field label="Actor">
                        <input
                            type="text"
                            value={String(filters.actorName ?? "")}
                            onChange={(event) => setFilter("actorName", event.target.value)}
                            placeholder="Name or e-mail"
                            className={FIELD_CLASS}
                        />
                    </Field>
                </div>

                <div className="flex items-center justify-between border-t border-border px-4 py-3">
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={activeCount === 0}
                        onClick={() => onChange(() => ({}))}
                        className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                        Clear all
                    </Button>

                    <Button size="sm" className="h-8" onClick={() => setOpen(false)}>
                        Done
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    );
}

export default AuditFilterPopover;
