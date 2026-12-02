import React, { useMemo } from "react";
import { Activity, Monitor, Smartphone, Tablet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { UserSessionDTO } from "@/types/features/auth";
import type { UserProfileData } from "../types";

interface RecentAccountActivityCardProps {
  profile: UserProfileData;
  sessions?: UserSessionDTO[];
  sessionsLoading?: boolean;
  sessionsError?: boolean;
  className?: string;
}

const formatDateTime = (dateStr: string | null | undefined): string | null => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;

  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
};

type DeviceKind = "desktop" | "mobile" | "tablet" | "unknown";

const describeSessionDevice = (ua?: string | null): { label: string; kind: DeviceKind } => {
  if (!ua || !ua.trim()) {
    return { label: "Unknown device", kind: "unknown" };
  }

  let kind: DeviceKind = "desktop";
  let os = "";

  if (/iPhone|iPod/.test(ua)) {
    kind = "mobile";
    os = "iOS";
  } else if (/iPad/.test(ua)) {
    kind = "tablet";
    os = "iOS";
  } else if (/Android/.test(ua)) {
    kind = /Mobile/.test(ua) ? "mobile" : "tablet";
    os = "Android";
  } else if (/Windows Phone|IEMobile/.test(ua)) {
    kind = "mobile";
    os = "Windows";
  } else if (/Windows/.test(ua)) {
    kind = "desktop";
    os = "Windows";
  } else if (/Mac OS|Macintosh/.test(ua)) {
    kind = "desktop";
    os = "macOS";
  } else if (/CrOS/.test(ua)) {
    kind = "desktop";
    os = "ChromeOS";
  } else if (/Linux|X11/.test(ua)) {
    kind = "desktop";
    os = "Linux";
  } else if (/Mobile|Mobi/i.test(ua)) {
    kind = "mobile";
  } else if (/Tablet/i.test(ua)) {
    kind = "tablet";
  }

  const deviceLabel =
    kind === "mobile" ? "Mobile" : kind === "tablet" ? "Tablet" : "Desktop";
  return {
    label: os ? `${deviceLabel} on ${os}` : deviceLabel,
    kind,
  };
};

const renderDeviceIcon = (kind: DeviceKind) => {
  if (kind === "mobile") {
    return <Smartphone className="size-3.5 shrink-0 text-muted-foreground" />;
  }
  if (kind === "tablet") {
    return <Tablet className="size-3.5 shrink-0 text-muted-foreground" />;
  }
  return <Monitor className="size-3.5 shrink-0 text-muted-foreground" />;
};

export const RecentAccountActivityCard: React.FC<RecentAccountActivityCardProps> = ({
  profile,
  sessions = [],
  sessionsLoading = false,
  sessionsError = false,
  className = "",
}) => {
  const recentSessions = useMemo(() => {
    if (!sessions || sessions.length === 0) return [];
    return [...sessions]
      .sort((a, b) => {
        const timeA = new Date(a.lastUsedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.lastUsedAt || b.createdAt || 0).getTime();
        return timeB - timeA;
      })
      .slice(0, 4);
  }, [sessions]);

  const fallbackLastLogin = formatDateTime(profile.lastLoginAt || profile.lastLogin);

  return (
    <Card className={`gap-3 p-4 shadow-xs ${className}`}>
      <CardHeader className="p-0">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm font-bold">
            <Activity className="size-4 text-muted-foreground" />
            Recent Account Activity
          </CardTitle>
          {!sessionsLoading && !sessionsError && recentSessions.length > 0 && (
            <span className="text-[11px] text-muted-foreground">
              Latest {recentSessions.length} session{recentSessions.length > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {sessionsLoading ? (
          <div className="space-y-1.5">
            <Skeleton className="h-9 w-full rounded-md" />
            <Skeleton className="h-9 w-full rounded-md" />
          </div>
        ) : sessionsError ? (
          <div className="rounded-md border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
            Recent session activity could not be loaded right now.
          </div>
        ) : recentSessions.length > 0 ? (
          <div className="divide-y divide-border rounded-md border border-border">
            {recentSessions.map((session) => {
              const timestamp = formatDateTime(session.lastUsedAt || session.createdAt);
              const device = describeSessionDevice(session.userAgent);
              return (
                <div
                  key={session.sessionId}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {renderDeviceIcon(device.kind)}
                    <span
                      className="truncate font-medium text-foreground"
                      title={session.userAgent ?? ""}
                    >
                      {device.label}
                    </span>
                    {session.current && (
                      <Badge className="h-4 bg-slate-900 px-1.5 text-[10px] text-white dark:bg-slate-100 dark:text-slate-900">
                        Current
                      </Badge>
                    )}
                  </div>
                  <div className="shrink-0 text-[11px] text-muted-foreground">
                    {session.ipAddress || "Unknown IP"}
                    {timestamp ? ` · ${timestamp}` : ""}
                  </div>
                </div>
              );
            })}
          </div>
        ) : fallbackLastLogin || profile.device ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs">
            <span className="font-medium text-foreground">
              {profile.device || "Latest sign-in"}
            </span>
            {fallbackLastLogin && (
              <span className="text-[11px] text-muted-foreground">{fallbackLastLogin}</span>
            )}
          </div>
        ) : (
          <div className="rounded-md border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground">
            No active session records available.
          </div>
        )}
      </CardContent>
    </Card>
  );
};
