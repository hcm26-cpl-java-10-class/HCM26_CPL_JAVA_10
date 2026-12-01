import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateRangeFilter } from "./DateRangeFilter";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { GitHubSort, GitHubTabPatch } from "../../github-tab.params";
import { useGitHubAccounts } from "../../useGitIntegration";

const ALL = "__all";
const DEFAULT = "__default";

/**
 * WS-GH-03: the developer, date and order filters of the former Git Activity tab, for the Commits and
 * Pull requests views. Authors are the project's GitHub accounts — members' and unmapped ones — so a
 * filter always matches what GitHub recorded. Dates are calendar days, both included.
 */
export function ActivityFilters({ projectId, author, from, to, sort, sortOptions, dateLabel, onChange }: {
  projectId: number;
  author?: string;
  from?: string;
  to?: string;
  sort?: GitHubSort;
  /** The list's default order comes first (`id` undefined). */
  sortOptions: Array<{ id?: GitHubSort; label: string }>;
  /** What the dates bound, e.g. "Committed" or "Created". */
  dateLabel: string;
  onChange: (patch: Pick<GitHubTabPatch, "author" | "from" | "to" | "sort">) => void;
}) {
  const accounts = useGitHubAccounts(projectId);
  const options: Array<{ login: string; label: string }> = [];
  for (const member of accounts.data?.members ?? []) {
    const login = member.github?.login;
    if (login) options.push({ login, label: `${member.name} (@${login})` });
  }
  for (const contributor of accounts.data?.unmapped ?? []) {
    if (contributor.login && !options.some(option => option.login.toLowerCase() === contributor.login!.toLowerCase())) {
      options.push({ login: contributor.login, label: `@${contributor.login} · unmapped` });
    }
  }
  // A filter set elsewhere (e.g. a click on a commit author) stays selectable even when it is not an account.
  if (author && !options.some(option => option.login.toLowerCase() === author.toLowerCase())) {
    options.unshift({ login: author, label: author });
  }
  const active = !!(author || from || sort);

  return <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-2">
    <Select value={author ?? ALL} onValueChange={value => onChange({ author: value === ALL ? undefined : value })}>
      <SelectTrigger size="sm" aria-label="Filter by developer" className="h-8 w-52 text-xs"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>All developers</SelectItem>
        {options.map(option => <SelectItem key={option.login} value={option.login}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
    <DateRangeFilter label={dateLabel} from={from} to={to} onChange={onChange} />
    <Select value={sort ?? DEFAULT} onValueChange={value => onChange({ sort: value === DEFAULT ? undefined : value as GitHubSort })}>
      <SelectTrigger size="sm" aria-label="Sort" className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
      <SelectContent>
        {sortOptions.map(option => <SelectItem key={option.id ?? DEFAULT} value={option.id ?? DEFAULT}>{option.label}</SelectItem>)}
      </SelectContent>
    </Select>
    {active && <Button variant="ghost" size="sm" className="h-8 text-xs"
      onClick={() => onChange({ author: undefined, from: undefined, to: undefined, sort: undefined })}>
      <X />Reset
    </Button>}
  </div>;
}
