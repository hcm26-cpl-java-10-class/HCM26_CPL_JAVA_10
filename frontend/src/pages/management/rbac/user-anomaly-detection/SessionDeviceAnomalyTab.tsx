import {
  userAnomalyDetectionApi,
  type SessionSecurityEvent,
  type SessionSecurityEventType,
  type SessionSecuritySeverity,
} from "@/api/features/rbac/user-anomaly-detection.api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, LoaderCircle, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

const SESSION_EVENTS_QUERY_KEY = ["ai-abnormal-user-detection", "session-events"];
const PAGE_SIZE = 10;

function formatDateTime(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")}/${part("month")}/${part("year")} ${part("hour")}:${part("minute")}`;
}

function eventLabel(type: SessionSecurityEventType) {
  return type === "REFRESH_TOKEN_REUSE"
    ? "Refresh token reuse"
    : "Untrusted device used for sensitive action";
}

export function SessionDeviceAnomalyTab({ isAdmin }: { isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  const [type, setType] = useState<SessionSecurityEventType | "">("");
  const [severity, setSeverity] = useState<SessionSecuritySeverity | "">("");
  const [reviewed, setReviewed] = useState<"pending" | "reviewed" | "all">("pending");
  const [userId, setUserId] = useState("");
  const parsedUserId = /^\d+$/.test(userId) && Number(userId) > 0 ? Number(userId) : undefined;
  const queryKey = [...SESSION_EVENTS_QUERY_KEY, isAdmin, page, type, severity, reviewed, userId];
  const eventsQuery = useQuery({
    queryKey,
    queryFn: () => isAdmin
      ? userAnomalyDetectionApi.getSessionSecurityEvents({
        page,
        size: PAGE_SIZE,
        type: type || undefined,
        severity: severity || undefined,
        userId: parsedUserId,
        reviewed: reviewed === "all" ? undefined : reviewed === "reviewed",
      })
      : userAnomalyDetectionApi.getMyPendingSessionSecurityEvents(page, PAGE_SIZE),
  });
  const eventPage = eventsQuery.data;

  const reviewMutation = useMutation({
    mutationFn: ({ eventId, outcome }: {
      eventId: number;
      outcome: "REAL_THREAT" | "FALSE_ALARM";
    }) => userAnomalyDetectionApi.reviewSessionSecurityEvent(eventId, { outcome }),
    onSuccess: async () => {
      toast.success("Session security event reviewed.");
      await queryClient.invalidateQueries({ queryKey: SESSION_EVENTS_QUERY_KEY });
    },
    onError: () => toast.error("Could not review this session security event."),
  });

  const trustMutation = useMutation({
    mutationFn: userAnomalyDetectionApi.trustCurrentDevice,
    onSuccess: async () => {
      toast.success("This device is now trusted.");
      await queryClient.invalidateQueries({ queryKey: SESSION_EVENTS_QUERY_KEY });
    },
    onError: () => toast.error("Could not trust this device. Please sign in again and retry."),
  });

  const pageCount = eventPage?.totalPages ?? 0;
  const currentPage = eventPage?.number ?? page;
  const ownUntrustedDeviceEvent = !isAdmin
    ? eventPage?.content.find((event) => event.type === "UNKNOWN_DEVICE_SENSITIVE_ACTION")
    : undefined;

  return (
    <div className="space-y-4">
      {!isAdmin && ownUntrustedDeviceEvent && (
        <Card className="border-border">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm font-medium">
              A new device was used for a sensitive action. Was this you?
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={trustMutation.isPending}
              onClick={() => trustMutation.mutate()}
            >
              {trustMutation.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
              This is my device
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <ShieldAlert className="size-4" />
            {isAdmin ? "Session & Device Events" : "Your Session & Device Alerts"}
          </CardTitle>
          {isAdmin && (
            <div className="flex flex-wrap gap-2">
              <input
                type="number"
                min="1"
                step="1"
                aria-label="Filter by user ID"
                placeholder="User ID"
                className="h-9 w-28 rounded-md border border-input bg-background px-3 text-sm"
                value={userId}
                onChange={(event) => {
                  setUserId(event.target.value);
                  setPage(0);
                }}
              />
              <select
                aria-label="Filter by event type"
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                value={type}
                onChange={(event) => {
                  setType(event.target.value as SessionSecurityEventType | "");
                  setPage(0);
                }}
              >
                <option value="">All event types</option>
                <option value="REFRESH_TOKEN_REUSE">Refresh token reuse</option>
                <option value="UNKNOWN_DEVICE_SENSITIVE_ACTION">Untrusted device action</option>
              </select>
              <select
                aria-label="Filter by severity"
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                value={severity}
                onChange={(event) => {
                  setSeverity(event.target.value as SessionSecuritySeverity | "");
                  setPage(0);
                }}
              >
                <option value="">All severities</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
              <select
                aria-label="Filter by review status"
                className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                value={reviewed}
                onChange={(event) => {
                  setReviewed(event.target.value as "pending" | "reviewed" | "all");
                  setPage(0);
                }}
              >
                <option value="pending">Needs review</option>
                <option value="reviewed">Reviewed</option>
                <option value="all">All review statuses</option>
              </select>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {eventsQuery.isPending ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" />
              Loading session security events...
            </div>
          ) : eventsQuery.isError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 py-6 text-sm text-destructive">
              <span>Could not load session security events.</span>
              <Button type="button" variant="outline" onClick={() => eventsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : eventPage?.content.length ? (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time</TableHead>
                      {isAdmin && <TableHead>User</TableHead>}
                      <TableHead>Event</TableHead>
                      <TableHead>Severity</TableHead>
                      {isAdmin && <TableHead>IP address</TableHead>}
                      <TableHead>Device</TableHead>
                      <TableHead>Review status</TableHead>
                      {isAdmin && <TableHead className="text-right">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {eventPage.content.map((event: SessionSecurityEvent) => (
                      <TableRow key={event.id}>
                        <TableCell className="whitespace-nowrap">{formatDateTime(event.createdAt)}</TableCell>
                        {isAdmin && (
                          <TableCell>
                            <div className="font-medium">{event.fullName || event.email || `User ${event.userId}`}</div>
                            {event.email && <div className="text-xs text-muted-foreground">{event.email}</div>}
                          </TableCell>
                        )}
                        <TableCell className="min-w-52">
                          <div>{eventLabel(event.type)}</div>
                          {event.detail && <div className="text-xs text-muted-foreground">{event.detail}</div>}
                        </TableCell>
                        <TableCell>
                          <span className="rounded-full bg-muted px-2 py-1 text-xs font-medium text-foreground">
                            {event.severity}
                          </span>
                        </TableCell>
                        {isAdmin && <TableCell>{event.ipAddress ?? "Not recorded"}</TableCell>}
                        <TableCell className="max-w-56 whitespace-normal break-words text-xs">
                          {event.userAgent ?? "Device details unavailable"}
                        </TableCell>
                        <TableCell>
                          {event.reviewed
                            ? `${event.reviewOutcome === "REAL_THREAT" ? "Real threat" : "False alarm"}${event.reviewedBy ? ` by ${event.reviewedBy}` : ""}`
                            : "Needs review"}
                        </TableCell>
                        {isAdmin && (
                          <TableCell>
                            {!event.reviewed && (
                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={reviewMutation.isPending}
                                  onClick={() => reviewMutation.mutate({ eventId: event.id, outcome: "REAL_THREAT" })}
                                >
                                  Real threat
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={reviewMutation.isPending}
                                  onClick={() => reviewMutation.mutate({ eventId: event.id, outcome: "FALSE_ALARM" })}
                                >
                                  False alarm
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted-foreground">
                <span>{eventPage.totalElements} events</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Previous events page"
                    disabled={currentPage === 0}
                    onClick={() => setPage((value) => Math.max(0, value - 1))}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <span>Page {currentPage + 1} of {Math.max(pageCount, 1)}</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Next events page"
                    disabled={currentPage + 1 >= pageCount}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-md border border-dashed px-4 py-8 text-center">
              <p className="text-sm text-muted-foreground">
                No security alerts are currently recorded. This list only shows refresh-token reuse and sensitive actions from untrusted devices.
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                Checked all retained session/device events. Last checked:{" "}
                {eventsQuery.dataUpdatedAt
                  ? formatDateTime(new Date(eventsQuery.dataUpdatedAt).toISOString())
                  : "Not available"}.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
