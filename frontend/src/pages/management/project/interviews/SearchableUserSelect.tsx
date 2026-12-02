import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { InterviewUserOption } from "@/types/features/mock-interviews";
import { Check, ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";

type SearchableUserSelectProps = {
  label: string;
  users: InterviewUserOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  noResultsLabel: string;
  searchPlaceholder: string;
  loadingLabel: string;
  loading?: boolean;
};

function userLabel(user: InterviewUserOption) {
  return user.name || user.email;
}

export function SearchableUserSelect({
  label,
  users,
  value,
  onChange,
  placeholder,
  noResultsLabel,
  searchPlaceholder,
  loadingLabel,
  loading = false,
}: SearchableUserSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selectedUser = users.find((user) => String(user.id) === value);
  const filteredUsers = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    if (!normalizedSearch) return users;
    return users.filter((user) =>
      `${user.name ?? ""} ${user.email}`.toLocaleLowerCase().includes(normalizedSearch),
    );
  }, [search, users]);

  const closeWithSelection = (userId: number) => {
    onChange(String(userId));
    setSearch("");
    setOpen(false);
  };

  return (
    <label className="grid gap-1.5 text-sm font-medium">
      {label}
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) setSearch("");
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-required="true"
            className="h-10 w-full justify-between gap-2 font-normal"
          >
            <span className="truncate text-left">
              {selectedUser
                ? `${userLabel(selectedUser)}${selectedUser.name && selectedUser.email ? ` · ${selectedUser.email}` : ""}`
                : placeholder}
            </span>
            <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-2">
          <Input
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
          <div className="mt-2 max-h-60 overflow-y-auto" role="listbox" aria-label={label}>
            {loading ? (
              <p className="p-3 text-sm text-muted-foreground" role="status">{loadingLabel}</p>
            ) : filteredUsers.length === 0 ? (
              <p className="p-3 text-sm text-muted-foreground">{noResultsLabel}</p>
            ) : (
              filteredUsers.map((user) => {
                const userId = String(user.id);
                const selected = userId === value;
                return (
                  <button
                    key={userId}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground"
                    onClick={() => closeWithSelection(user.id)}
                  >
                    <span className="min-w-0">
                      <span className="block truncate">{userLabel(user)}</span>
                      {user.name && <span className="block truncate text-xs text-muted-foreground">{user.email}</span>}
                    </span>
                    {selected && <Check className="size-4 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })
            )}
          </div>
        </PopoverContent>
      </Popover>
    </label>
  );
}
