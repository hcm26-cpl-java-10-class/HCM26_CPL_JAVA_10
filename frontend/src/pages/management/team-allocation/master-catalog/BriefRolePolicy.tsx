import { Badge } from "@/components/ui/badge";
import type { AssignmentBriefNode, AssignmentRolePolicy } from "@/types/features/project-assignment";

const roleStyles: Record<string, string> = {
  PM: "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300",
  BA: "bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300",
  DEV: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  QA: "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300",
};

function quotaLabel(quota: AssignmentRolePolicy["quotas"][number]) {
  if (quota.min === quota.max) return `Đúng ${quota.min} người`;
  if (quota.max >= 2147483647) return quota.min > 0 ? `Tối thiểu ${quota.min} người` : "Không bắt buộc";
  if (quota.min === 0) return `Không bắt buộc · tối đa ${quota.max} người`;
  return `${quota.min}–${quota.max} người`;
}

/** Published rules, shown consistently for the whole Master and each assigned module. */
export function BriefRolePolicy({ node, compact = false }: { node: AssignmentBriefNode; compact?: boolean }) {
  const policy = node.rolePolicy;
  return <div role="group" aria-label={`Quy định vai trò của ${node.name}`} className="grid gap-3">
    <div className="space-y-1.5">
      <Badge variant="outline" className={policy.allowMultiRole
        ? "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200"
        : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"}>
        {policy.allowMultiRole ? "Cho phép kiêm nhiệm" : "Không cho phép kiêm nhiệm"}
      </Badge>
      <p className="text-xs leading-relaxed text-muted-foreground">{policy.allowMultiRole
        ? "Một người có thể giữ nhiều vai trò và được tính cho từng vai trò đó. Team vẫn cần đúng 1 PM."
        : "Mỗi người chỉ giữ một vai trò. Team cần phân đủ người cho từng vai trò, trong đó có đúng 1 PM."}</p>
    </div>
    {policy.quotas.length > 0 ? <dl className={compact ? "grid grid-cols-2 gap-2" : "grid grid-cols-2 gap-2 sm:grid-cols-4"}>
      {policy.quotas.map(quota => <div key={quota.role} className="min-w-0 rounded-lg border bg-background p-2.5">
        <dt className={"w-fit rounded-md px-2 py-0.5 text-xs font-semibold " + (roleStyles[quota.role] ?? "bg-muted text-foreground")}>{quota.role}</dt>
        <dd className="mt-1 text-xs leading-relaxed text-muted-foreground">{quotaLabel(quota)}</dd>
      </div>)}
    </dl> : <p className="text-xs text-muted-foreground">Phiên bản này chưa khai báo định suất riêng cho từng vai trò.</p>}
  </div>;
}
