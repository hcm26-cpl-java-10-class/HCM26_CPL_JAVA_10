import React from "react";
import { Mail, IdCard, Building2, UserCheck, X, Check, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { UserProfileData } from "../types";

interface ProfileSummaryCardProps {
  profile: UserProfileData;
  isEditing: boolean;
  disabled?: boolean;
  isSaving?: boolean;
  onTriggerUpdateProfile: () => void;
  onCancelEditing: () => void;
}

export const ProfileSummaryCard: React.FC<ProfileSummaryCardProps> = ({
  profile,
  isEditing,
  disabled = false,
  isSaving = false,
  onTriggerUpdateProfile,
  onCancelEditing,
}) => {
  const isActive = profile.status !== "Inactive";
  const codeLabel = profile.role?.toUpperCase() === "STUDENT" ? "Student ID" : "Employee ID";

  return (
    <Card className="w-full gap-0 py-0 shadow-xs">
      <CardContent className="px-5 py-3.5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-900 text-base font-bold tracking-wider text-white select-none dark:border-slate-700 dark:bg-slate-100 dark:text-slate-900">
              {profile.initials || "TA"}
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">
                  {profile.fullName || "Unnamed User"}
                </h2>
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

              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                <span className="font-medium text-foreground/85">{profile.role || "USER"}</span>
                {profile.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="size-3 text-muted-foreground" />
                    <span className="truncate">{profile.email}</span>
                  </span>
                )}
                {profile.employeeCode && (
                  <span className="inline-flex items-center gap-1">
                    <IdCard className="size-3 text-muted-foreground" />
                    <span>
                      {codeLabel}:{" "}
                      <span className="font-medium text-foreground">{profile.employeeCode}</span>
                    </span>
                  </span>
                )}
                {profile.department && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="size-3 text-muted-foreground" />
                    {profile.department}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {!isEditing ? (
              <Button
                type="button"
                size="sm"
                disabled={disabled}
                onClick={onTriggerUpdateProfile}
                className="h-8 cursor-pointer px-3 text-xs font-medium shadow-xs"
              >
                <UserCheck className="mr-1.5 size-3.5" />
                Edit Profile
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={onCancelEditing}
                  disabled={isSaving}
                  className="h-8 cursor-pointer px-3 text-xs"
                >
                  <X className="mr-1 size-3.5" />
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  form="profile-form"
                  disabled={isSaving}
                  className="h-8 cursor-pointer px-3 text-xs font-medium shadow-xs"
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Check className="mr-1 size-3.5" />
                      Save Changes
                    </>
                  )}
                </Button>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
