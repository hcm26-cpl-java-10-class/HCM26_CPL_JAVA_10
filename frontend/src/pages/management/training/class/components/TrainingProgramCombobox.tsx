import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { nativeSelectClassName } from "@/components/common/NativeSelect";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { TrainingProgramItem } from "@/types/features/content";

type Props = Pick<ComponentProps<"input">, "disabled" | "aria-busy" | "aria-invalid" | "aria-describedby"> & {
    id: string;
    programs: TrainingProgramItem[];
    selected?: TrainingProgramItem;
    unavailableLabel?: string;
    onSelect: (program: TrainingProgramItem) => void;
};

function programLabel(program: TrainingProgramItem) {
    return `${program.code} — ${program.name}${program.version ? ` · Phiên bản ${program.version}` : ""}`;
}

export function TrainingProgramCombobox({ id, programs, selected, unavailableLabel, onSelect, ...inputProps }: Props) {
    const anchor = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState<string | null>(null);
    const [activeId, setActiveId] = useState<number>();
    const expanded = open && !inputProps.disabled;
    const listId = `${id}-options`;
    const keyword = search?.trim().toLowerCase();
    const options = keyword
        ? programs.filter(({ code, name }) => [code, name].some(text => text.toLowerCase().includes(keyword)))
        : programs;
    const activeIndex = options.findIndex(program => program.id === activeId);
    const activeOptionId = expanded && activeIndex >= 0 ? `${listId}-${activeId}` : undefined;

    useEffect(() => {
        if (activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView?.({ block: "nearest" });
    }, [activeOptionId]);

    function changeOpen(next: boolean) {
        setSearch(null);
        setActiveId(undefined);
        setOpen(next);
    }

    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.nativeEvent.isComposing) return;

        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            const next = event.key === "ArrowDown"
                ? Math.min(activeIndex + 1, options.length - 1)
                : activeIndex < 0 ? options.length - 1 : Math.max(0, activeIndex - 1);
            setActiveId(options[next]?.id);
        } else if (event.key === "Enter") {
            event.preventDefault();
            if (!expanded) {
                changeOpen(true);
                return;
            }
            const option = options[activeIndex] ?? options[0];
            if (option) select(option);
        }
    }

    function select(program: TrainingProgramItem) {
        onSelect(program);
        changeOpen(false);
    }

    return (
        <Popover open={expanded} onOpenChange={changeOpen}>
            <PopoverAnchor ref={anchor} className="relative">
                <input
                    {...inputProps}
                    ref={input}
                    id={id}
                    type="text"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={expanded}
                    aria-controls={expanded ? listId : undefined}
                    aria-activedescendant={activeOptionId}
                    aria-required="true"
                    autoComplete="off"
                    className={cn(nativeSelectClassName, "appearance-none pr-9 truncate placeholder:text-current")}
                    placeholder="-- Chọn Chương trình đào tạo --"
                    value={expanded && search !== null ? search : selected ? programLabel(selected) : unavailableLabel ?? ""}
                    onClick={event => {
                        if (!expanded) {
                            event.currentTarget.select();
                            changeOpen(true);
                        }
                    }}
                    onFocus={event => event.currentTarget.select()}
                    onChange={event => {
                        setSearch(event.target.value);
                        setActiveId(undefined);
                        setOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
                />
                <button
                    type="button"
                    tabIndex={-1}
                    disabled={inputProps.disabled}
                    aria-label="Hiển thị danh sách chương trình đào tạo"
                    className="absolute inset-y-0 right-0 px-3 text-muted-foreground disabled:cursor-not-allowed"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => {
                        input.current?.focus();
                        input.current?.select();
                        changeOpen(!expanded || search !== null);
                    }}
                >
                    <ChevronDown aria-hidden="true" className="size-4" />
                </button>
            </PopoverAnchor>
            <PopoverContent
                align="start"
                role="presentation"
                className="max-h-[min(15rem,var(--radix-popover-content-available-height))] w-[var(--radix-popover-trigger-width)] overflow-y-auto p-0"
                onOpenAutoFocus={event => event.preventDefault()}
                onCloseAutoFocus={event => event.preventDefault()}
                onInteractOutside={event => {
                    const target = event.detail.originalEvent.target;
                    if (target instanceof Node && anchor.current?.contains(target)) event.preventDefault();
                }}
            >
                <ul id={listId} role="listbox" aria-labelledby={`${id}-label`} className="py-1">
                    {options.map(program => (
                        <li
                            key={program.id}
                            id={`${listId}-${program.id}`}
                            role="option"
                            aria-selected={program.id === selected?.id}
                            data-active={program.id === activeId}
                            className="cursor-pointer px-3 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground data-[active=true]:bg-accent data-[active=true]:text-accent-foreground aria-selected:font-medium"
                            onMouseDown={event => event.preventDefault()}
                            onClick={() => select(program)}
                        >
                            {programLabel(program)}
                        </li>
                    ))}
                </ul>
                {options.length === 0 &&
                    <p role="status" className="px-3 pb-2 text-sm text-muted-foreground">Không tìm thấy chương trình đào tạo.</p>}
            </PopoverContent>
        </Popover>
    );
}
