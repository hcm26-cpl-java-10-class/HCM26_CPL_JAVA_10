import { useQuery } from "@tanstack/react-query";
import { useSelector } from "react-redux";
import { useLocation } from "react-router-dom";
import { auditLogApi } from "@/api";
import type { RootState } from "@/store/store";
import { isAuditAdmin } from "@/components/audit/auditAccess";
import { resolveAuditEntityType } from "@/components/audit/auditEntityRoutes";
import { AuditHistoryButton } from "@/components/audit/AuditHistoryButton";

/**
 * One "History" button in the shared page header (MainLayout), so every admin page has the same
 * entry to the audit history of its own feature, whatever the page looks like.
 */
export function PageHistoryButton() {
  const roles = useSelector((state: RootState) => state.auth.roles);
  const { pathname } = useLocation();

  const admin = isAuditAdmin(roles);

  const { data } = useQuery({
    queryKey: ["audit-log-filter-options"],
    queryFn: auditLogApi.getFilterOptions,
    enabled: admin,
    staleTime: 5 * 60_000,
  });

  if (!admin || pathname.startsWith("/admin/audit-log")) return null;

  const entityType = resolveAuditEntityType(pathname, data?.entityTypes ?? []);

  if (!entityType) return null;

  return (
    <AuditHistoryButton
      entityType={entityType}
      label="Audit history"
      title={`Change history of ${entityType} (who changed what, and when)`}
    />
  );
}
