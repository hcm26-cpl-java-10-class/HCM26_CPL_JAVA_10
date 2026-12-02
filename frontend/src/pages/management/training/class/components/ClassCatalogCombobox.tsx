import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { nativeSelectClassName } from "@/components/common/NativeSelect";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type CatalogOption = { id: number; code: string; name: string; version?: string | null };

type Props = Pick<ComponentProps<"input">, "disabled" | "aria-busy" | "aria-invalid" | "aria-describedby"> & {
    id: string;
    options: CatalogOption[];
    selected?: CatalogOption;
    unavailableLabel?: string;
    placeholder: string;
    toggleLabel: string;
    emptyMessage: string;
    onSelect: (option: CatalogOption) => void;
};

function optionLabel(option: CatalogOption) {
    return `${option.code} — ${option.name}${option.version ? ` · Phiên bản ${option.version}` : ""}`;
}

export function ClassCatalogCombobox({
    id, options: catalog, selected, unavailableLabel, placeholder, toggleLabel, emptyMessage, onSelect, ...inputProps
}: Props) {
    const anchor = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState<string | null>(null);
    const [activeId, setActiveId] = useState<number>();
    const expanded = open && !inputProps.disabled;
    const listId = `${id}-options`;
    const keyword = search?.trim().toLowerCase();
    const options = keyword
        ? catalog.filter(({ code, name }) => [code, name].some(text => text.toLowerCase().includes(keyword)))
        : catalog;
    const activeIndex = options.findIndex(option => option.id === activeId);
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

    function select(option: CatalogOption) {
        onSelect(option);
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
                    placeholder={placeholder}
                    value={expanded && search !== null ? search : selected ? optionLabel(selected) : unavailableLabel ?? ""}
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
                    aria-label={toggleLabel}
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
                    {options.map(option => (
                        <li
                            key={option.id}
                            id={`${listId}-${option.id}`}
                            role="option"
                            aria-selected={option.id === selected?.id}
                            data-active={option.id === activeId}
                            className="cursor-pointer px-3 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground data-[active=true]:bg-accent data-[active=true]:text-accent-foreground aria-selected:font-medium"
                            onMouseDown={event => event.preventDefault()}
                            onClick={() => select(option)}
                        >
                            {optionLabel(option)}
                        </li>
                    ))}
                </ul>
                {options.length === 0 &&
                    <p role="status" className="px-3 pb-2 text-sm text-muted-foreground">{emptyMessage}</p>}
            </PopoverContent>
        </Popover>
    );
}
