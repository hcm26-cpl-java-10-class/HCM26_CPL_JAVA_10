import { Check, ChevronsUpDown } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ComboboxOption {
  value: string;
  label: string;
  keywords?: string;
  group?: string;
}

interface ComboboxProps {
  options: ComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowCustom?: boolean;
  invalid?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

/** Searchable single value picker. With allowCustom, typing immediately updates the value. */
export function Combobox({
  options,
  value,
  onValueChange,
  placeholder = "Select an option...",
  searchPlaceholder = "Search...",
  emptyText = "No options found.",
  allowCustom = false,
  invalid = false,
  disabled = false,
  className,
  "aria-label": ariaLabel,
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const normalizedQuery = query.trim().toLowerCase();
  const filtered = useMemo(
    () => options.filter((option) =>
      `${option.label} ${option.value} ${option.keywords ?? ""} ${option.group ?? ""}`
        .toLowerCase().includes(normalizedQuery),
    ),
    [normalizedQuery, options],
  );
  const selected = options.find((option) => option.value === value);
  const exactOption = options.some((option) => option.value.toLowerCase() === query.trim().toLowerCase());

  return (
    <Popover modal={false} open={open} onOpenChange={(nextOpen) => { setOpen(nextOpen); if (!nextOpen) { setQuery(""); setActiveIndex(0); } }}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-invalid={invalid}
          disabled={disabled}
          className={cn("w-full justify-between font-normal", invalid && "border-destructive focus-visible:ring-destructive", className)}
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>{(selected?.label ?? value) || placeholder}</span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-2" onWheel={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()}>
        <Input
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
            if (allowCustom) onValueChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActiveIndex((index) => Math.min(index + 1, filtered.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter" && filtered[activeIndex]) {
              event.preventDefault();
              onValueChange(filtered[activeIndex].value);
              setOpen(false);
              setQuery("");
            } else if (event.key === "Enter" && allowCustom) {
              event.preventDefault();
              onValueChange(query);
              setOpen(false);
            }
          }}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
        />
        <div className="mt-2 max-h-60 overflow-y-auto overscroll-contain" role="listbox" onWheel={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()}>
          {filtered.map((option, index) => (
            <button
              type="button"
              role="option"
              aria-selected={value === option.value}
              aria-current={activeIndex === index ? "true" : undefined}
              tabIndex={-1}
              key={option.value}
              className={cn("flex w-full items-center justify-between rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent hover:text-accent-foreground", activeIndex === index && "bg-accent text-accent-foreground")}
              onClick={() => { onValueChange(option.value); setOpen(false); setQuery(""); }}
            >
              <span className="min-w-0 truncate">{option.label}</span>
              {value === option.value && <Check className="ml-2 size-4 shrink-0" />}
            </button>
          ))}
          {allowCustom && query.trim() && !exactOption && (
            <button
              type="button"
              className="mt-1 w-full rounded-sm border-t px-2 py-2 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              onClick={() => { onValueChange(query); setOpen(false); setQuery(""); }}
            >Use “{query}”</button>
          )}
          {filtered.length === 0 && !(allowCustom && query.trim()) && (
            <p className="px-2 py-3 text-center text-sm text-muted-foreground">{emptyText}</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

interface MultiComboboxProps {
  options: ComboboxOption[];
  values: string[];
  onValuesChange: (values: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  invalid?: boolean;
  disabled?: boolean;
  "aria-label"?: string;
}

/** Searchable grouped multi picker with group level select/deselect controls. */
export function MultiCombobox({
  options,
  values,
  onValuesChange,
  placeholder = "Select options...",
  searchPlaceholder = "Search options...",
  invalid = false,
  disabled = false,
  "aria-label": ariaLabel,
}: MultiComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const selected = new Set(values);
  const filtered = options.filter((option) =>
    `${option.label} ${option.value} ${option.keywords ?? ""} ${option.group ?? ""}`
      .toLowerCase().includes(query.trim().toLowerCase()),
  );
  const groups = new Map<string, ComboboxOption[]>();
  filtered.forEach((option) => {
    const group = option.group || "Other";
    groups.set(group, [...(groups.get(group) ?? []), option]);
  });

  const toggleOption = (value: string) => onValuesChange(
    selected.has(value) ? values.filter((current) => current !== value) : [...values, value],
  );
  let optionIndex = -1;

  return (
    <Popover modal={false} open={open} onOpenChange={(nextOpen) => { setOpen(nextOpen); if (!nextOpen) { setQuery(""); setActiveIndex(0); } }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" role="combobox" aria-expanded={open} aria-label={ariaLabel}
          aria-invalid={invalid} disabled={disabled}
          className={cn("w-full justify-between font-normal", invalid && "border-destructive focus-visible:ring-destructive")}>
          <span className={cn("truncate", !values.length && "text-muted-foreground")}>
            {values.length ? `${values.length} permissions selected` : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-2" onWheel={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()}>
        <Input autoFocus value={query} onChange={(event) => { setQuery(event.target.value); setActiveIndex(0); }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActiveIndex((index) => Math.min(index + 1, filtered.length - 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActiveIndex((index) => Math.max(index - 1, 0));
            } else if (event.key === "Enter" && filtered[activeIndex]) {
              event.preventDefault();
              toggleOption(filtered[activeIndex].value);
            }
          }}
          placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
        <div className="mt-2 max-h-80 overflow-y-auto overscroll-contain" onWheel={(e) => e.stopPropagation()} onTouchMove={(e) => e.stopPropagation()}>
          {[...groups].map(([group, groupOptions]) => {
            const groupValues = groupOptions.map((option) => option.value);
            const selectedCount = groupValues.filter((value) => selected.has(value)).length;
            const allSelected = selectedCount === groupValues.length;
            return (
              <section key={group} className="py-1">
                <div className="sticky top-0 flex items-center justify-between bg-popover px-2 py-1 text-xs font-semibold text-muted-foreground">
                  <span>{group}</span>
                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs"
                    onClick={() => onValuesChange(allSelected
                      ? values.filter((value) => !groupValues.includes(value))
                      : [...new Set([...values, ...groupValues])])}>
                    {allSelected ? "Deselect group" : "Select group"}
                  </Button>
                </div>
                {groupOptions.map((option) => {
                  optionIndex += 1;
                  const currentIndex = optionIndex;
                  return (
                  <button type="button" role="option" aria-selected={selected.has(option.value)} key={option.value}
                    aria-current={activeIndex === currentIndex ? "true" : undefined} tabIndex={-1}
                    className={cn("flex w-full items-start gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent", activeIndex === currentIndex && "bg-accent")}
                    onClick={() => toggleOption(option.value)}>
                    <span aria-hidden="true" className={cn("mt-0.5 grid size-4 shrink-0 place-items-center rounded-[4px] border", selected.has(option.value) && "border-primary bg-primary text-primary-foreground")}>
                      {selected.has(option.value) && <Check className="size-3" />}
                    </span>
                    <span className="min-w-0"><span className="block break-all font-mono text-xs">{option.label}</span>
                      {option.keywords && <span className="block truncate text-xs text-muted-foreground">{option.keywords}</span>}</span>
                  </button>
                  );
                })}
              </section>
            );
          })}
          {!groups.size && <p className="px-2 py-3 text-center text-sm text-muted-foreground">No permissions found.</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
