import type { GitFilterContributor } from "@/api/features/workspace-git.api";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface GitDeveloperSelection {
  developerId?: number;
  contributorId?: number;
}

/**
 * Developer filter shared by the Git Activity tabs: LMS members (`developerId`) plus the GitHub accounts that are
 * not mapped to an LMS account yet (`contributorId`), so their activity can still be selected.
 */
export function GitDeveloperSelect({ developers, contributors = [], value, onChange, label, className, disabled }: {
  developers: Array<{ id: number; name: string; login?: string | null }>;
  contributors?: GitFilterContributor[];
  value: GitDeveloperSelection;
  onChange: (value: GitDeveloperSelection) => void;
  label: string;
  className?: string;
  disabled?: boolean;
}) {
  const selected = value.developerId != null ? `developer:${value.developerId}`
    : value.contributorId != null ? `contributor:${value.contributorId}` : "all";
  return <Select value={selected} disabled={disabled} onValueChange={next => {
    const [kind, id] = next.split(":");
    onChange({
      developerId: kind === "developer" ? Number(id) : undefined,
      contributorId: kind === "contributor" ? Number(id) : undefined,
    });
  }}>
    <SelectTrigger aria-label={label} className={className}><SelectValue placeholder="All developers" /></SelectTrigger>
    <SelectContent><SelectItem value="all">All developers</SelectItem>
      {developers.map(developer => <SelectItem key={`developer-${developer.id}`} value={`developer:${developer.id}`}>
        {developer.name}{developer.login ? ` (@${developer.login})` : ""}
      </SelectItem>)}
      {contributors.length > 0 && <SelectGroup>
        <SelectLabel className="text-xs text-muted-foreground">Unmapped GitHub accounts</SelectLabel>
        {contributors.map(contributor => <SelectItem key={`contributor-${contributor.id}`} value={`contributor:${contributor.id}`}>
          {contributor.name}{contributor.login && contributor.login !== contributor.name ? ` (@${contributor.login})` : ""}
          {contributor.bot ? " · bot" : ""}
        </SelectItem>)}
      </SelectGroup>}
    </SelectContent>
  </Select>;
}
