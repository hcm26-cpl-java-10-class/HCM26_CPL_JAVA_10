import React from "react";
import { Link } from "react-router-dom";
import { Shield, Monitor, KeyRound, ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface AccountSecurityCardProps {
  twoFactorEnabled?: boolean | null;
  twoFactorLoading?: boolean;
  activeSessionsCount?: number;
  sessionsLoading?: boolean;
  sessionsError?: boolean;
  className?: string;
}

export const AccountSecurityCard: React.FC<AccountSecurityCardProps> = ({
  twoFactorEnabled = null,
  twoFactorLoading = false,
  activeSessionsCount = 0,
  sessionsLoading = false,
  sessionsError = false,
  className = "",
}) => {
  return (
    <Card className={`gap-3 p-4 shadow-xs ${className}`}>
      <CardHeader className="p-0">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm font-bold">
            <Shield className="size-4 text-muted-foreground" />
            Security Overview
          </CardTitle>
          <Link
            to="/account/security"
            className="inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline"
          >
            Security tab
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-3 p-0">
        {/* 2FA & Active Sessions side-by-side */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              <KeyRound className="size-3" />
              Two-Factor (2FA)
            </div>
            <div className="mt-1">
              {twoFactorLoading ? (
                <Skeleton className="h-5 w-16" />
              ) : twoFactorEnabled === true ? (
                <Badge className="h-5 bg-slate-900 px-2 text-[11px] text-white dark:bg-slate-100 dark:text-slate-900">
                  Enabled
                </Badge>
              ) : twoFactorEnabled === false ? (
                <Badge
                  variant="outline"
                  className="h-5 border-slate-300 px-2 text-[11px] text-muted-foreground dark:border-slate-700"
                >
                  Not enabled
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">Unavailable</span>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              <Monitor className="size-3" />
              Active Sessions
            </div>
            <div className="mt-1 text-sm font-bold tabular-nums text-foreground">
              {sessionsLoading ? (
                <Skeleton className="h-5 w-10" />
              ) : sessionsError ? (
                <span className="text-xs font-normal text-muted-foreground">Unavailable</span>
              ) : (
                activeSessionsCount
              )}
            </div>
          </div>
        </div>

        <p className="text-[11px] text-muted-foreground">
          Manage your password, two-factor authentication, and active sign-in sessions in the{" "}
          <Link to="/account/security" className="font-medium text-foreground hover:underline">
            Security tab
          </Link>
          .
        </p>
      </CardContent>
    </Card>
  );
};
