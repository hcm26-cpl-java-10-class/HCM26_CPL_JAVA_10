import { notificationApi } from "@/api";
import { notificationQueryKey } from "@/api/features/notification.api";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { NotificationDTO } from "@/types";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TooltipWrapper } from "@/components/datatable/common/TooltipWrapper";
import { toast } from "sonner";

function formatRelativeTime(value: string) {
  const deltaSeconds = Math.round((new Date(value).getTime() - Date.now()) / 1000);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 31_536_000],
    ["month", 2_592_000],
    ["week", 604_800],
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  const formatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  for (const [unit, seconds] of units) {
    if (Math.abs(deltaSeconds) >= seconds) {
      return formatter.format(Math.round(deltaSeconds / seconds), unit);
    }
  }
  return formatter.format(deltaSeconds, "second");
}

export function NotificationBell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const notificationsQuery = useInfiniteQuery({
    queryKey: notificationQueryKey,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => notificationApi.getMine(pageParam, 30),
    getNextPageParam: (lastPage) => {
      const nextPage = (lastPage.page ?? 0) + 1;
      return nextPage < (lastPage.totalPages ?? 0) ? nextPage : undefined;
    },
    refetchInterval: 30_000,
  });

  const markRead = useMutation({
    mutationFn: async ({ id, targetUrl }: { id: number; targetUrl?: string }) => {
      await notificationApi.markRead(id);
      return targetUrl;
    },
    onSuccess: async (targetUrl) => {
      await queryClient.invalidateQueries({ queryKey: notificationQueryKey });
      if (targetUrl?.startsWith("/")) {
        navigate(targetUrl);
      }
    },
  });

  const markAllRead = useMutation({
    mutationFn: notificationApi.markAllRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notificationQueryKey }),
  });

  const pages = notificationsQuery.data?.pages ?? [];
  const data = pages[0];
  const notifications = pages.flatMap((page) => page.items);
  const unreadCount = data?.unreadCount ?? 0;
  const unreadUserAlert = notifications.find(
    (notification) => !notification.read && notification.type === "SUSPICIOUS_LOGIN_USER",
  );
  const unreadUserAlertId = unreadUserAlert?.id;

  useEffect(() => {
    if (!data?.hasUnreadSuspiciousLoginAlert && !unreadUserAlertId) return;
    const reminderKey = "suspicious-login-reminder-shown";
    const reminderId = unreadUserAlertId ? String(unreadUserAlertId) : "unread-alert";
    if (sessionStorage.getItem(reminderKey) === reminderId) return;
    toast.info("You have an unread suspicious login alert. Please review Notifications.");
    sessionStorage.setItem(reminderKey, reminderId);
  }, [data?.hasUnreadSuspiciousLoginAlert, unreadUserAlertId]);

  const openNotification = (notification: NotificationDTO) => {
    if (notification.read) {
      if (notification.targetUrl?.startsWith("/")) {
        navigate(notification.targetUrl);
      }
      return;
    }
    markRead.mutate({ id: notification.id, targetUrl: notification.targetUrl });
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) void notificationsQuery.refetch();
      }}
    >
      <PopoverTrigger asChild>
        <div>
          <TooltipWrapper content="Notifications">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="relative text-muted-foreground"
              aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
            >
              <Bell className="size-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold leading-4 text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Button>
          </TooltipWrapper>
        </div>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <div>
            <h2 className="font-semibold">Notifications</h2>
            <p className="text-xs text-muted-foreground">{unreadCount} unread</p>
          </div>
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1.5"
              disabled={markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
            >
              <CheckCheck className="size-4" /> Mark all as read
            </Button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto">
          {notificationsQuery.isLoading ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Loading notifications...</p>
          ) : notificationsQuery.isError ? (
            <div className="space-y-3 p-6 text-center">
              <p className="text-sm text-destructive">Could not load notifications.</p>
              <Button variant="outline" size="sm" onClick={() => void notificationsQuery.refetch()}>
                Try again
              </Button>
            </div>
          ) : notifications.length ? (
            <>
            {notifications.map((notification) => (
              <button
                key={notification.id}
                type="button"
                className={cn(
                  "flex w-full gap-3 border-b px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-accent",
                  !notification.read && "bg-blue-50/70 dark:bg-blue-950/20",
                )}
                onClick={() => openNotification(notification)}
              >
                <span
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    notification.read ? "bg-transparent" : "bg-blue-600",
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{notification.title}</span>
                  <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">
                    {notification.message}
                  </span>
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    {formatRelativeTime(notification.createdAt)}
                  </span>
                </span>
              </button>
            ))}
            {notificationsQuery.hasNextPage && (
              <Button
                type="button"
                variant="ghost"
                className="w-full rounded-none"
                disabled={notificationsQuery.isFetchingNextPage}
                onClick={() => void notificationsQuery.fetchNextPage()}
              >
                {notificationsQuery.isFetchingNextPage ? "Loading..." : "Load more"}
              </Button>
            )}
            </>
          ) : (
            <p className="p-8 text-center text-sm text-muted-foreground">No notifications</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

