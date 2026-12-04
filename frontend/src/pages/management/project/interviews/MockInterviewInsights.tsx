import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { describeApiError } from "@/utils/api-error.utils";
import type {
  InterviewActionItem,
  InterviewBookingRequest,
  InterviewType,
  InterviewUserOption,
  StudentInterview,
} from "@/types/features/mock-interviews";
import { useMockInterviewLanguage } from "./mock-interview-language-context";
import { SearchableUserSelect } from "./SearchableUserSelect";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Clock3,
  Plus,
  Sparkles,
  Users,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

type Confirmation = {
  title: string;
  description: string;
  label: string;
  action: () => void;
};

function displayTime(value: string, timeZone: string) {
  return `${value.replace("T", " ")} (${timeZone})`;
}

function errorText(error: unknown) {
  return describeApiError(error).message;
}

function statusClass(status: string) {
  const active = status === "OPEN" || status === "APPROVED" || status === "BOOKED";
  return active
    ? "rounded-full border-slate-400 bg-slate-200 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
    : "rounded-full border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
}

function progressPercent(session: StudentInterview) {
  const scored = session.scores.filter((item) => item.score != null && item.maxScore > 0);
  const totalWeight = scored.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight === 0) return null;
  return Math.round(
    scored.reduce((sum, item) => sum + (Number(item.score) / item.maxScore) * item.weight * 100, 0)
      / totalWeight,
  );
}

export function InterviewProgressPanel({ sessions }: { sessions: StudentInterview[] }) {
  const { t } = useMockInterviewLanguage();
  const publishedSessions = sessions
    .filter((session) => session.feedbackPublished)
    .map((session) => ({ session, percent: progressPercent(session) }))
    .filter((row): row is { session: StudentInterview; percent: number } => row.percent != null)
    .sort((left, right) => left.session.startsAt.localeCompare(right.session.startsAt));

  const trend = publishedSessions.map(({ session, percent }, index) => ({
    attempt: `#${index + 1}`,
    score: percent,
    date: session.startsAt.slice(0, 10),
  }));
  const competencyMap = new Map<string, { score: number; count: number }>();
  for (const { session } of publishedSessions) {
    for (const criterion of session.scores) {
      if (criterion.score == null || criterion.maxScore <= 0) continue;
      const current = competencyMap.get(criterion.competencyName) ?? { score: 0, count: 0 };
      current.score += (Number(criterion.score) / criterion.maxScore) * 100;
      current.count += 1;
      competencyMap.set(criterion.competencyName, current);
    }
  }
  const competencyRows = [...competencyMap.entries()]
    .map(([name, value]) => ({ name, score: Math.round(value.score / value.count) }))
    .sort((left, right) => left.score - right.score);

  return (
    <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2"><Sparkles className="size-4" />{t("Practice progress")}</CardTitle>
          <CardDescription>{t("Based only on feedback your interviewer has published.")}</CardDescription>
        </div>
        {publishedSessions.length > 0 && (
          <Badge variant="outline" className={statusClass("neutral")}>
            {publishedSessions.length} {t(publishedSessions.length === 1 ? "review" : "reviews")}
          </Badge>
        )}
      </CardHeader>
      <CardContent className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        {publishedSessions.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed px-6 text-center xl:col-span-2">
            <span className="grid size-11 place-items-center rounded-xl border bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
              <Sparkles className="size-5" />
            </span>
            <p className="mt-3 font-medium">{t("Your progress will appear here")}</p>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">
              {t("Complete a practice interview and wait for your interviewer to publish the scorecard. No sample scores are shown.")}
            </p>
          </div>
        ) : (
          <>
            <section aria-label={t("Score trend")} className="min-w-0">
              <h3 className="mb-3 text-sm font-medium">{t("Weighted score trend")}</h3>
              <div className="h-64 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend} margin={{ top: 8, right: 12, bottom: 4, left: -16 }}>
                    <defs>
                      <linearGradient id="interviewProgressFill" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="#334155" stopOpacity={0.24} />
                        <stop offset="95%" stopColor="#334155" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="attempt" tickLine={false} axisLine={false} />
                    <YAxis domain={[0, 100]} tickLine={false} axisLine={false} tickFormatter={(value: number) => `${value}%`} />
                    <Tooltip
                      formatter={(value) => [`${value}%`, t("Weighted score")]}
                      labelFormatter={(label, payload) => {
                        const point = payload?.[0]?.payload as { date?: string } | undefined;
                        return point?.date ? `${label} · ${point.date}` : label;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="score"
                      stroke="#334155"
                      strokeWidth={2.5}
                      fill="url(#interviewProgressFill)"
                      activeDot={{ r: 5, fill: "#0f172a" }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              {publishedSessions.length < 2 && (
                <p className="mt-2 text-xs text-muted-foreground">{t("Publish another scorecard to compare your progress over time.")}</p>
              )}
            </section>
            <section aria-label={t("Competency performance")} className="min-w-0">
              <h3 className="mb-3 text-sm font-medium">{t("Competency snapshot")}</h3>
              {competencyRows.length === 0 ? (
                <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">{t("No published competency scores yet.")}</p>
              ) : (
                <div className="h-64 min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={competencyRows} layout="vertical" margin={{ top: 4, right: 18, bottom: 4, left: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tickLine={false} axisLine={false} tickFormatter={(value: number) => `${value}%`} />
                      <YAxis type="category" dataKey="name" width={104} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(value) => [`${value}%`, t("Average score")]} />
                      <Bar dataKey="score" fill="#475569" radius={[0, 5, 5, 0]} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function InterviewReminderSettings() {
  const { t } = useMockInterviewLanguage();
  const queryClient = useQueryClient();
  const preferenceQuery = useQuery({
    queryKey: ["mock-interviews", "reminder-preference"],
    queryFn: mockInterviewApi.getReminderPreference,
    retry: false,
  });
  const updateMutation = useMutation({
    mutationFn: mockInterviewApi.updateReminderPreference,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["mock-interviews", "reminder-preference"] });
      toast.success(t("Reminder preference updated."));
    },
    onError: (error: unknown) => toast.error(errorText(error)),
  });

  return (
    <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
      <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <Clock3 className="size-4" />
          </span>
          <div>
            <h2 className="font-medium">{t("Interview reminders")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("Choose when you receive an in-app reminder for upcoming sessions.")}</p>
          </div>
        </div>
        {preferenceQuery.isPending ? (
          <p role="status" className="text-sm text-muted-foreground">{t("Loading preference…")}</p>
        ) : preferenceQuery.isError ? (
          <div role="alert" className="flex items-center gap-2 text-sm">
            <span>{errorText(preferenceQuery.error)}</span>
            <Button size="sm" variant="outline" onClick={() => void preferenceQuery.refetch()}>{t("Retry")}</Button>
          </div>
        ) : (
          <label className="grid gap-1 text-sm">
            <span className="font-medium">{t("Remind me")}</span>
            <select
              className="h-10 min-w-48 rounded-lg border bg-background px-3"
              value={preferenceQuery.data.reminderHours}
              disabled={updateMutation.isPending}
              onChange={(event) => {
                const value = event.target.value;
                const hours = value === "1" ? 1 : value === "24" ? 24 : value === "48" ? 48 : 0;
                updateMutation.mutate(hours);
              }}
            >
              <option value={48}>{t("48 hours before")}</option>
              <option value={24}>{t("24 hours before")}</option>
              <option value={1}>{t("1 hour before")}</option>
              <option value={0}>{t("No reminder")}</option>
            </select>
          </label>
        )}
      </CardContent>
    </Card>
  );
}

export function InterviewAvailabilityWorkspace({
  studentView,
  canManage,
  canScore,
  types,
  interviewers,
  interviewersLoading,
}: {
  studentView: boolean;
  canManage: boolean;
  canScore: boolean;
  types: InterviewType[];
  interviewers: InterviewUserOption[];
  interviewersLoading: boolean;
}) {
  const { t } = useMockInterviewLanguage();
  const queryClient = useQueryClient();
  const [interviewTypeId, setInterviewTypeId] = useState("");
  const [interviewerId, setInterviewerId] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [timeZone, setTimeZone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [formError, setFormError] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const slotsQuery = useQuery({
    queryKey: ["mock-interviews", "availability", studentView ? "open" : "managed"],
    queryFn: studentView ? mockInterviewApi.getOpenAvailability : mockInterviewApi.getAvailability,
    enabled: studentView || canManage || canScore,
    retry: false,
  });
  const requestsQuery = useQuery({
    queryKey: ["mock-interviews", "booking-requests", studentView ? "mine" : "managed"],
    queryFn: studentView ? mockInterviewApi.getMyBookingRequests : mockInterviewApi.getBookingRequests,
    enabled: studentView || canManage || canScore,
    retry: false,
  });

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["mock-interviews", "availability"] }),
      queryClient.invalidateQueries({ queryKey: ["mock-interviews", "booking-requests"] }),
      queryClient.invalidateQueries({ queryKey: ["mock-interviews", "sessions"] }),
      queryClient.invalidateQueries({ queryKey: ["mock-interviews", "mine"] }),
    ]);
  };
  const createSlotMutation = useMutation({
    mutationFn: () => {
      if (!interviewTypeId || !startsAt || !timeZone.trim()) {
        throw new Error(t("Choose an interview format, date and time, and time zone."));
      }
      if (canManage && !interviewerId) throw new Error(t("Choose the interviewer who is offering this time."));
      if (timeZone.trim().length > 64 || meetingUrl.trim().length > 1000) {
        throw new Error(t("Time zone is limited to 64 characters and meeting URL to 1,000."));
      }
      return mockInterviewApi.createAvailability({
        interviewerId: interviewerId ? Number(interviewerId) : undefined,
        interviewTypeId: Number(interviewTypeId),
        startsAt,
        timeZone: timeZone.trim(),
        meetingUrl: meetingUrl.trim(),
      });
    },
    onSuccess: async () => {
      await refresh();
      setInterviewTypeId("");
      setInterviewerId("");
      setStartsAt("");
      setMeetingUrl("");
      setFormError("");
      toast.success(t("Availability published for student booking."));
    },
    onError: (error: unknown) => setFormError(errorText(error)),
  });
  const requestMutation = useMutation({
    mutationFn: mockInterviewApi.requestBooking,
    onSuccess: async () => {
      await refresh();
      toast.success(t("Request sent. The interviewer must approve it before the session is scheduled."));
    },
    onError: (error: unknown) => toast.error(errorText(error)),
  });
  const withdrawMutation = useMutation({
    mutationFn: mockInterviewApi.withdrawBooking,
    onSuccess: async () => {
      await refresh();
      toast.success(t("Booking request withdrawn."));
    },
    onError: (error: unknown) => toast.error(errorText(error)),
  });
  const cancelSlotMutation = useMutation({
    mutationFn: mockInterviewApi.cancelAvailability,
    onSuccess: async () => {
      await refresh();
      toast.success(t("Availability slot removed."));
    },
    onError: (error: unknown) => toast.error(errorText(error)),
  });
  const approveMutation = useMutation({
    mutationFn: mockInterviewApi.approveBooking,
    onSuccess: async () => {
      await refresh();
      toast.success(t("Booking approved and interview scheduled."));
    },
    onError: (error: unknown) => toast.error(errorText(error)),
  });
  const rejectMutation = useMutation({
    mutationFn: mockInterviewApi.rejectBooking,
    onSuccess: async () => {
      await refresh();
      toast.success(t("Request declined. The time is available again."));
    },
    onError: (error: unknown) => toast.error(errorText(error)),
  });

  const requests = requestsQuery.data ?? [];
  const slots = slotsQuery.data ?? [];
  const pendingRequests = requests.filter((request) => request.status === "PENDING");
  const canPublishAvailability = !studentView && (canManage || canScore);

  return (
    <section className="space-y-5">
      {canPublishAvailability && (
        <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Plus className="size-4" />{t("Publish interviewer availability")}</CardTitle>
            <CardDescription>{t("Students can request a published slot. It becomes a scheduled interview only after approval.")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
              onSubmit={(event: FormEvent<HTMLFormElement>) => {
                event.preventDefault();
                setFormError("");
                createSlotMutation.mutate();
              }}
            >
              {canManage && (
                <SearchableUserSelect
                  label={t("Interviewer")}
                  users={interviewers}
                  value={interviewerId}
                  onChange={setInterviewerId}
                  placeholder={t("Select an interviewer")}
                  searchPlaceholder={t("Search by name or email…")}
                  noResultsLabel={t("No matching people found.")}
                  loadingLabel={t("Searching people…")}
                  loading={interviewersLoading}
                />
              )}
              <label className="grid gap-1.5 text-sm font-medium">{t("Interview format")}
                <select className="h-10 rounded-lg border bg-background px-3" required value={interviewTypeId} onChange={(event) => setInterviewTypeId(event.target.value)}>
                  <option value="">{t("Select a format")}</option>
                  {types.map((type) => <option key={type.id} value={type.id}>{type.name} · {type.durationMinutes} {t("minutes")}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-medium">{t("Date and start time")}
                <Input required type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
              </label>
              <label className="grid gap-1.5 text-sm font-medium">{t("IANA time zone")}
                <Input required maxLength={64} value={timeZone} onChange={(event) => setTimeZone(event.target.value)} placeholder="Region/City" />
              </label>
              <label className="grid gap-1.5 text-sm font-medium xl:col-span-2">{t("Meeting room URL")} <span className="font-normal text-muted-foreground">({t("optional")})</span>
                <Input type="url" maxLength={1000} value={meetingUrl} onChange={(event) => setMeetingUrl(event.target.value)} placeholder="https://" />
              </label>
              {formError && <p role="alert" className="text-sm text-destructive md:col-span-2 xl:col-span-3">{formError}</p>}
              <div className="flex items-end md:col-span-2 xl:col-span-3">
                <Button className="rounded-xl" disabled={createSlotMutation.isPending || !types.length}>
                  {createSlotMutation.isPending ? t("Publishing…") : t("Publish time")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {studentView && (
        <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><CalendarClock className="size-4" />{t("Available practice times")}</CardTitle>
            <CardDescription>{t("Choose a time that works for you. Your interviewer will approve or decline the request.")}</CardDescription>
          </CardHeader>
          <CardContent>
            {slotsQuery.isPending ? <p role="status" className="py-6 text-center text-sm text-muted-foreground">{t("Loading available times…")}</p>
              : slotsQuery.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
                <span>{t("Available times could not be loaded: {error}", { error: errorText(slotsQuery.error) })}</span>
                <Button size="sm" variant="outline" onClick={() => void slotsQuery.refetch()}>{t("Retry")}</Button>
              </div>
                : slots.length === 0 ? <div className="rounded-xl border border-dashed px-5 py-10 text-center">
                  <CalendarClock className="mx-auto size-6 text-muted-foreground" />
                  <p className="mt-3 font-medium">{t("No open times right now")}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{t("Check back later. New times appear as interviewers publish availability.")}</p>
                </div>
                  : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {slots.map((slot) => (
                      <article key={slot.id} className="rounded-xl border p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md motion-reduce:transition-none">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-medium">{slot.interviewTypeName}</h3>
                            <p className="mt-1 text-xs text-muted-foreground">{slot.durationMinutes} {t("minutes")}</p>
                          </div>
                          <Badge variant="outline" className={statusClass(slot.status)}>{t(slot.status)}</Badge>
                        </div>
                        <p className="mt-4 text-sm font-medium tabular-nums">{displayTime(slot.startsAt, slot.timeZone)}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{t("with {name}", { name: slot.interviewerName })}</p>
                        <Button
                          className="mt-4 w-full rounded-lg"
                          variant="outline"
                          disabled={requestMutation.isPending}
                          onClick={() => setConfirmation({
                            title: t("Request this interview time?"),
                            description: t("{type} with {interviewer} at {time}. The slot is reserved while the interviewer reviews your request.", {
                              type: slot.interviewTypeName,
                              interviewer: slot.interviewerName,
                              time: displayTime(slot.startsAt, slot.timeZone),
                            }),
                            label: t("Send request"),
                            action: () => requestMutation.mutate(slot.id),
                          })}
                        >
                          {t("Request time")}
                        </Button>
                      </article>
                    ))}
                  </div>}
          </CardContent>
        </Card>
      )}

      <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {studentView ? <Clock3 className="size-4" /> : <Users className="size-4" />}
            {studentView ? t("My booking requests") : t("Booking requests")}
            {pendingRequests.length > 0 && <Badge variant="outline" className={statusClass("pending")}>{pendingRequests.length} {t("pending")}</Badge>}
          </CardTitle>
          <CardDescription>
            {studentView ? t("A request is not a confirmed interview until your interviewer approves it.") : t("Review requests for slots assigned to you. Approval creates the interview and scorecard.")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {requestsQuery.isPending ? <p role="status" className="py-6 text-center text-sm text-muted-foreground">{t("Loading booking requests…")}</p>
            : requestsQuery.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
              <span>{t("Booking requests could not be loaded: {error}", { error: errorText(requestsQuery.error) })}</span>
              <Button size="sm" variant="outline" onClick={() => void requestsQuery.refetch()}>{t("Retry")}</Button>
            </div>
              : requests.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
                {studentView ? t("You have not requested an interview time yet.") : t("No learners have requested your availability.")}
              </p>
                : requests.map((request) => (
                  <BookingRequestCard
                    key={request.id}
                    request={request}
                    studentView={studentView}
                    onWithdraw={() => setConfirmation({
                      title: t("Withdraw booking request?"),
                      description: t("The time will be released for other learners to request."),
                      label: t("Withdraw request"),
                      action: () => withdrawMutation.mutate(request.id),
                    })}
                    onApprove={() => setConfirmation({
                      title: t("Approve and schedule this interview?"),
                      description: t("This creates a confirmed {type} session with {student} at {time}.", {
                        type: request.interviewTypeName,
                        student: request.studentName,
                        time: displayTime(request.startsAt, request.timeZone),
                      }),
                      label: t("Approve request"),
                      action: () => approveMutation.mutate(request.id),
                    })}
                    onReject={() => setConfirmation({
                      title: t("Decline this booking request?"),
                      description: t("The learner will be notified and the time will become available again."),
                      label: t("Decline request"),
                      action: () => rejectMutation.mutate(request.id),
                    })}
                    busy={withdrawMutation.isPending || approveMutation.isPending || rejectMutation.isPending}
                  />
                ))}
        </CardContent>
      </Card>

      {!studentView && (
        <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
          <CardHeader>
            <CardTitle>{t("Published availability")}</CardTitle>
            <CardDescription>{t("Open times are bookable; requested times are held until you decide.")}</CardDescription>
          </CardHeader>
          <CardContent>
            {slotsQuery.isPending ? <p role="status" className="text-sm text-muted-foreground">{t("Loading availability…")}</p>
              : slotsQuery.isError ? <p role="alert" className="text-sm">{t("Availability could not be loaded: {error}", { error: errorText(slotsQuery.error) })}</p>
                : slots.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t("No availability has been published.")}</p>
                  : <div className="divide-y rounded-xl border">
                    {slots.map((slot) => (
                      <div key={slot.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div className="min-w-0">
                          <p className="font-medium">{slot.interviewTypeName} · {slot.durationMinutes} {t("minutes")}</p>
                          <p className="mt-1 text-sm text-muted-foreground">{displayTime(slot.startsAt, slot.timeZone)} · {slot.interviewerName}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={statusClass(slot.status)}>{t(slot.status)}</Badge>
                          {slot.status === "OPEN" && <Button
                            size="sm"
                            variant="outline"
                            disabled={cancelSlotMutation.isPending}
                            onClick={() => setConfirmation({
                              title: t("Remove this available time?"),
                              description: t("Students will no longer be able to request this slot."),
                              label: t("Remove time"),
                              action: () => cancelSlotMutation.mutate(slot.id),
                            })}
                          >{t("Remove")}</Button>}
                        </div>
                      </div>
                    ))}
                  </div>}
          </CardContent>
        </Card>
      )}

      <Dialog open={confirmation !== null} onOpenChange={(open) => { if (!open) setConfirmation(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmation?.title}</DialogTitle>
            <DialogDescription>{confirmation?.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmation(null)}>{t("Go back")}</Button>
            <Button
              type="button"
              onClick={() => {
                const action = confirmation?.action;
                setConfirmation(null);
                action?.();
              }}
            >
              {confirmation?.label ?? t("Confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function BookingRequestCard({
  request,
  studentView,
  onWithdraw,
  onApprove,
  onReject,
  busy,
}: {
  request: InterviewBookingRequest;
  studentView: boolean;
  onWithdraw: () => void;
  onApprove: () => void;
  onReject: () => void;
  busy: boolean;
}) {
  const { t } = useMockInterviewLanguage();
  return (
    <article className="flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-medium">{request.interviewTypeName}</h3>
          <Badge variant="outline" className={statusClass(request.status)}>{t(request.status)}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {studentView
            ? t("Interviewer: {name}", { name: request.interviewerName })
            : t("Learner: {name}", { name: request.studentName })}
          {" · "}{displayTime(request.startsAt, request.timeZone)}
        </p>
      </div>
      {request.status === "PENDING" && (
        studentView ? (
          <Button size="sm" variant="outline" disabled={busy} onClick={onWithdraw}>{t("Withdraw")}</Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={onReject}>{t("Decline")}</Button>
            <Button size="sm" disabled={busy} onClick={onApprove}>{t("Approve & schedule")}</Button>
          </div>
        )
      )}
    </article>
  );
}

export function InterviewActionPlanPanel({
  interviewId,
  studentView,
}: {
  interviewId: number;
  studentView: boolean;
}) {
  const { t } = useMockInterviewLanguage();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [formError, setFormError] = useState("");
  const query = useQuery({
    queryKey: ["mock-interviews", "action-items", interviewId],
    queryFn: () => mockInterviewApi.getActionItems(interviewId),
    retry: false,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["mock-interviews", "action-items", interviewId] });
  const createMutation = useMutation({
    mutationFn: () => {
      if (!title.trim()) throw new Error(t("Enter an action title."));
      if (title.trim().length > 120 || description.length > 1000) {
        throw new Error(t("Action titles are limited to 120 characters and details to 1,000."));
      }
      return mockInterviewApi.createActionItem(interviewId, {
        title: title.trim(),
        description: description.trim(),
        dueDate: dueDate || null,
      });
    },
    onSuccess: async () => {
      await refresh();
      setTitle("");
      setDescription("");
      setDueDate("");
      setFormError("");
      toast.success(t("Practice action added."));
    },
    onError: (error: unknown) => setFormError(errorText(error)),
  });
  const completionMutation = useMutation({
    mutationFn: ({ item, completed }: { item: InterviewActionItem; completed: boolean }) =>
      mockInterviewApi.updateActionItemCompletion(item.id, { version: item.version, completed }),
    onSuccess: () => refresh(),
    onError: (error: unknown) => toast.error(errorText(error)),
  });
  const items = query.data ?? [];

  return (
    <Card className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><CheckCircle2 className="size-4" />{t("Practice action plan")}</CardTitle>
        <CardDescription>
          {studentView ? t("Turn your published feedback into focused next steps.") : t("Add concrete follow-up actions after publishing the scorecard.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.isPending ? <p role="status" className="text-sm text-muted-foreground">{t("Loading practice actions…")}</p>
          : query.isError ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm">
            <span>{t("Practice actions could not be loaded: {error}", { error: errorText(query.error) })}</span>
            <Button size="sm" variant="outline" onClick={() => void query.refetch()}>{t("Retry")}</Button>
          </div>
            : items.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-sm text-muted-foreground">
              {studentView ? t("Your interviewer has not added any follow-up actions yet.") : t("No practice actions have been added to this session.")}
            </p>
              : <ul className="space-y-2">
                {items.map((item) => {
                  const completed = item.completedAt != null;
                  return (
                    <li key={item.id} className={`flex gap-3 rounded-xl border p-4 transition-colors ${completed ? "bg-slate-50/80 dark:bg-slate-900/40" : ""}`}>
                      {studentView && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={completed
                            ? t("Mark {title} incomplete", { title: item.title })
                            : t("Mark {title} complete", { title: item.title })}
                          disabled={completionMutation.isPending}
                          onClick={() => completionMutation.mutate({ item, completed: !completed })}
                          className="mt-0.5 size-6 shrink-0"
                        >
                          {completed ? <Check className="size-4" /> : <Circle className="size-4" />}
                        </Button>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className={`font-medium ${completed ? "text-muted-foreground line-through" : ""}`}>{item.title}</h3>
                          {item.dueDate && <span className="text-xs text-muted-foreground">{t("Due {date}", { date: item.dueDate })}</span>}
                        </div>
                        {item.description && <p className="mt-1 whitespace-pre-wrap text-sm leading-5 text-muted-foreground">{item.description}</p>}
                      </div>
                    </li>
                  );
                })}
              </ul>}

        {!studentView && (
          <form
            className="grid gap-3 border-t pt-4 sm:grid-cols-2"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              setFormError("");
              createMutation.mutate();
            }}
          >
            <label className="grid gap-1.5 text-sm font-medium sm:col-span-2">{t("Next practice action")}
              <Input maxLength={120} required value={title} onChange={(event) => setTitle(event.target.value)} placeholder={t("e.g. Practise explaining database indexing trade-offs")} />
              <span className="text-right text-xs font-normal text-muted-foreground">{title.length} / 120 {t("characters")}</span>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">{t("Guidance")}
              <Textarea rows={2} maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} placeholder={t("Describe an achievable next step.")} />
              <span className="text-right text-xs font-normal text-muted-foreground">{description.length} / 1,000 {t("characters")}</span>
            </label>
            <label className="grid gap-1.5 text-sm font-medium">{t("Target date")} <span className="font-normal text-muted-foreground">({t("optional")})</span>
              <Input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </label>
            {formError && <p role="alert" className="text-sm text-destructive sm:col-span-2">{formError}</p>}
            <div className="sm:col-span-2">
              <Button size="sm" className="rounded-lg" disabled={createMutation.isPending}>
                <Plus className="mr-1.5 size-4" />{createMutation.isPending ? t("Adding…") : t("Add action")}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
