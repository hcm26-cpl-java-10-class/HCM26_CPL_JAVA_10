import { useMemo, useState } from "react";
import { Check, Filter, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface AuditFilterOption {
    label: string;
    value: string;
}

interface AuditFilterDialogProps {
    filters: Record<string, unknown>;
    /** Called with the complete new filter set when the admin presses Apply. */
    onApply: (next: Record<string, unknown>) => void;
    actionOptions: AuditFilterOption[];
    entityTypeOptions: AuditFilterOption[];
}

const FILTER_KEYS = ["action", "entityType", "actorName", "result"] as const;

/** Groups the (many) actions so the admin scans a few headings instead of one 50-line list. */
const ACTION_GROUPS: { title: string; test: (action: string) => boolean }[] = [
    {
        title: "Sign-in & session",
        test: (a) => /LOGIN|LOGOUT|PASSWORD|VERIFY|REGISTER|SESSION|TOKEN/.test(a),
    },
    {
        title: "Security",
        test: (a) => /BLOCK|LOCK|DISMISS|REVOKE|DENIED|ABUSE/.test(a),
    },
    { title: "Export & import", test: (a) => /EXPORT|IMPORT|DOWNLOAD/.test(a) },
    {
        title: "Delete & remove",
        test: (a) => /DELETE|REMOVE|UNLINK|CANCEL|ARCHIVE|DEACTIVATE/.test(a),
    },
    {
        title: "Create & add",
        test: (a) => /^(CREATE|ADD|INVITE|BATCH|UPLOAD|ASSIGN|LINK|CLONE|COPY)/.test(a),
    },
];

const OTHER_GROUP = "Update & workflow";

function groupActions(options: AuditFilterOption[]) {
    const groups = new Map<string, AuditFilterOption[]>();

    options.forEach((option) => {
        const group =
            ACTION_GROUPS.find((candidate) => candidate.test(option.value))?.title ??
            OTHER_GROUP;
        groups.set(group, [...(groups.get(group) ?? []), option]);
    });

    const order = [...ACTION_GROUPS.map((group) => group.title), OTHER_GROUP];

    return order
        .filter((title) => groups.has(title))
        .map((title) => ({ title, options: groups.get(title) ?? [] }));
}

function SectionTitle({ children }: { children: string }) {
    return (
        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {children}
        </h3>
    );
}

function Chip({
    selected,
    onClick,
    children,
}: {
    selected: boolean;
    onClick: () => void;
    children: string;
}) {
    return (
        <button
            type="button"
            aria-pressed={selected}
            onClick={onClick}
            className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition",
                selected
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-border bg-card text-foreground/80 hover:bg-muted",
            )}
        >
            {selected && <Check size={12} />}
            {children}
        </button>
    );
}

function SearchBox({
    value,
    onChange,
    placeholder,
}: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
}) {
    return (
        <div className="relative mb-2">
            <Search
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
                type="text"
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                className="h-8 w-full rounded-md border border-border bg-card pl-8 pr-2 text-xs outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
            />
        </div>
    );
}

/**
 * Advanced filter for the audit log. Edits a draft and applies it with one button, so the table does
 * not reload on every click. The shared datatable FilterPopover is left alone (other pages use it).
 */
export function AuditFilterDialog({
    filters,
    onApply,
    actionOptions,
    entityTypeOptions,
}: AuditFilterDialogProps) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState<Record<string, string>>({});
    const [actionSearch, setActionSearch] = useState("");
    const [typeSearch, setTypeSearch] = useState("");

    const countOf = (source: Record<string, unknown>) =>
        FILTER_KEYS.filter((key) => {
            const value = source[key];
            return value !== undefined && value !== "";
        }).length;

    const appliedCount = countOf(filters);
    const draftCount = countOf(draft);

    const openDialog = (next: boolean) => {
        if (next) {
            const initial: Record<string, string> = {};

            FILTER_KEYS.forEach((key) => {
                const value = filters[key];
                if (value !== undefined && value !== "") initial[key] = String(value);
            });

            setDraft(initial);
            setActionSearch("");
            setTypeSearch("");
        }

        setOpen(next);
    };

    const toggle = (key: string, value: string) =>
        setDraft((previous) => {
            const next = { ...previous };

            if (next[key] === value) {
                delete next[key];
            } else {
                next[key] = value;
            }

            return next;
        });

    const setText = (key: string, value: string) =>
        setDraft((previous) => {
            const next = { ...previous };

            if (value) {
                next[key] = value;
            } else {
                delete next[key];
            }

            return next;
        });

    const visibleActions = useMemo(() => {
        const term = actionSearch.trim().toLowerCase();

        return term
            ? actionOptions.filter(
                  (option) =>
                      option.label.toLowerCase().includes(term) ||
                      option.value.toLowerCase().includes(term),
              )
            : actionOptions;
    }, [actionOptions, actionSearch]);

    const actionGroups = useMemo(() => groupActions(visibleActions), [visibleActions]);

    const visibleTypes = useMemo(() => {
        const term = typeSearch.trim().toLowerCase();

        return term
            ? entityTypeOptions.filter((option) =>
                  option.label.toLowerCase().includes(term),
              )
            : entityTypeOptions;
    }, [entityTypeOptions, typeSearch]);

    const apply = () => {
        onApply({ ...draft });
        setOpen(false);
    };

    return (
        <Dialog open={open} onOpenChange={openDialog}>
            <DialogTrigger asChild>
                <Button variant="outline" className="h-9 gap-1.5">
                    <Filter size={14} />
                    Filters
                    {appliedCount > 0 && (
                        <Badge className="ml-0.5 h-5 min-w-5 rounded-full px-1.5 text-xs">
                            {appliedCount}
                        </Badge>
                    )}
                </Button>
            </DialogTrigger>

            <DialogContent
                className="flex max-h-[88vh] flex-col gap-0 p-0 sm:max-w-2xl"
                showCloseButton
            >
                <DialogHeader className="border-b border-border px-5 py-4">
                    <DialogTitle className="text-base font-semibold">
                        Advanced filter
                        {draftCount > 0 && (
                            <span className="ml-2 rounded-full bg-indigo-500/10 px-2 py-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-300">
                                {draftCount} selected
                            </span>
                        )}
                    </DialogTitle>
                    <DialogDescription>
                        Narrow the log by who acted, what they did, on which object and with what
                        result. The date range is set above the table.
                    </DialogDescription>
                </DialogHeader>

                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
                    <section>
                        <SectionTitle>Actor</SectionTitle>
                        <input
                            type="text"
                            value={draft.actorName ?? ""}
                            onChange={(event) => setText("actorName", event.target.value)}
                            placeholder="Name or e-mail of the person who acted"
                            className="h-9 w-full rounded-lg border border-border bg-card px-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
                        />
                    </section>

                    <section>
                        <SectionTitle>Result</SectionTitle>
                        <div
                            role="group"
                            aria-label="Result"
                            className="inline-flex rounded-lg border border-border bg-card p-0.5"
                        >
                            {(
                                [
                                    ["", "All results"],
                                    ["SUCCESS", "Success only"],
                                    ["FAILURE", "Failures / denials"],
                                ] as [string, string][]
                            ).map(([value, label]) => {
                                const active = (draft.result ?? "") === value;

                                return (
                                    <button
                                        key={value || "all"}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => setText("result", value)}
                                        className={cn(
                                            "h-8 rounded-md px-3 text-xs font-medium transition",
                                            active
                                                ? value === "FAILURE"
                                                    ? "bg-red-600 text-white shadow-sm"
                                                    : "bg-indigo-600 text-white shadow-sm"
                                                : "text-foreground/70 hover:bg-muted",
                                        )}
                                    >
                                        {label}
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section>
                        <SectionTitle>Action</SectionTitle>
                        <SearchBox
                            value={actionSearch}
                            onChange={setActionSearch}
                            placeholder="Search actions..."
                        />
                        <div className="max-h-56 space-y-3 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
                            {actionGroups.length === 0 && (
                                <p className="text-xs text-muted-foreground">
                                    No action matches your search.
                                </p>
                            )}

                            {actionGroups.map((group) => (
                                <div key={group.title}>
                                    <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">
                                        {group.title}
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {group.options.map((option) => (
                                            <Chip
                                                key={option.value}
                                                selected={draft.action === option.value}
                                                onClick={() => toggle("action", option.value)}
                                            >
                                                {option.label}
                                            </Chip>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section>
                        <SectionTitle>Object type</SectionTitle>
                        <SearchBox
                            value={typeSearch}
                            onChange={setTypeSearch}
                            placeholder="Search object types..."
                        />
                        <div className="max-h-40 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
                            {visibleTypes.length === 0 ? (
                                <p className="text-xs text-muted-foreground">
                                    No object type matches your search.
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-1.5">
                                    {visibleTypes.map((option) => (
                                        <Chip
                                            key={option.value}
                                            selected={draft.entityType === option.value}
                                            onClick={() => toggle("entityType", option.value)}
                                        >
                                            {option.label}
                                        </Chip>
                                    ))}
                                </div>
                            )}
                        </div>
                    </section>
                </div>

                <DialogFooter className="flex-row items-center justify-between gap-2 border-t border-border px-5 py-3 sm:justify-between">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={draftCount === 0}
                        onClick={() => setDraft({})}
                        className="text-xs text-muted-foreground hover:text-foreground"
                    >
                        Reset all filters
                    </Button>

                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setOpen(false)}
                        >
                            Cancel
                        </Button>
                        <Button type="button" size="sm" onClick={apply}>
                            Apply filters{draftCount > 0 ? ` (${draftCount})` : ""}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export default AuditFilterDialog;
