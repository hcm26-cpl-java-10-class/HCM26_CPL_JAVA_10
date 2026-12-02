import React, { useMemo } from "react";
import { CheckCircle2, Shield, UserCog } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { UserProfileData } from "../types";

interface AccountOverviewCardProps {
  profile: UserProfileData;
}

interface CompletionField {
  label: string;
  filled: boolean;
}

export const AccountOverviewCard: React.FC<AccountOverviewCardProps> = ({ profile }) => {
  const isActive = profile.status !== "Inactive";
  const roles = useMemo(() => {
    const raw = profile.roles && profile.roles.length > 0 ? profile.roles : [profile.role];
    return Array.from(new Set(raw.map((r) => r?.trim()).filter(Boolean)));
  }, [profile.role, profile.roles]);

  const completion = useMemo(() => {
    const fields: CompletionField[] = [
      { label: "Full Name", filled: Boolean(profile.fullName?.trim()) },
      { label: "Email", filled: Boolean(profile.email?.trim()) },
      { label: "Phone Number", filled: Boolean(profile.phoneNumber?.trim()) },
      {
        label: profile.role?.toUpperCase() === "STUDENT" ? "Student Code" : "Employee Code",
        filled: Boolean(profile.employeeCode?.trim()),
      },
      { label: "Role", filled: Boolean(profile.role?.trim()) },
      { label: "Department", filled: Boolean(profile.department?.trim()) },
    ];

    const completedCount = fields.filter((f) => f.filled).length;
    const percentage = Math.round((completedCount / fields.length) * 100);
    const missingFields = fields.filter((f) => !f.filled).map((f) => f.label);

    return { completedCount, totalCount: fields.length, percentage, missingFields };
  }, [profile]);

  return (
    <Card className="gap-3 p-4 shadow-xs">
      <CardHeader className="p-0">
        <CardTitle className="flex items-center gap-2 text-sm font-bold">
          <UserCog className="size-4 text-muted-foreground" />
          Account Overview
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-3 p-0">
        {/* Account Status & Account Type/Role side-by-side */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
            <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Account Status
            </div>
            <div className="mt-1 flex items-center">
              <Badge
                variant={isActive ? "default" : "outline"}
                className={
                  isActive
                    ? "h-5 bg-slate-900 px-2 text-[11px] text-white dark:bg-slate-100 dark:text-slate-900"
                    : "h-5 border-slate-300 px-2 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-400"
                }
              >
                {profile.status}
              </Badge>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
            <div className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Account Type
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {roles.length > 0 ? (
                roles.map((roleName) => (
                  <Badge
                    key={roleName}
                    variant="outline"
                    className="h-5 border-slate-300 px-2 text-[11px] font-semibold text-foreground dark:border-slate-700"
                  >
                    <Shield className="mr-1 size-3 text-muted-foreground" />
                    {roleName}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-muted-foreground">Not assigned</span>
              )}
            </div>
          </div>
        </div>

        {/* Flattened Profile Completion */}
        <div className="space-y-1.5 pt-0.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">Profile Completion</span>
            <span className="font-bold tabular-nums text-foreground">
              {completion.percentage}%
            </span>
          </div>

          <Progress value={completion.percentage} className="h-1.5" />

          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
            <span>
              {completion.completedCount} of {completion.totalCount} fields completed
            </span>
            {completion.percentage === 100 ? (
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <CheckCircle2 className="size-3" /> Complete
              </span>
            ) : (
              <span>Missing: {completion.missingFields.join(", ")}</span>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
