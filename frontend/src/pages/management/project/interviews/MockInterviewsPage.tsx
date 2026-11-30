import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { MainLayout } from "@/components/layout/MainLayout";
import {
  InterviewActionPlanPanel,
  InterviewAvailabilityWorkspace,
  InterviewProgressPanel,
  InterviewReminderSettings,
} from "./MockInterviewInsights";
import {
  MockInterviewLanguageProvider,
  MockInterviewLanguageSwitcher,
} from "./MockInterviewLanguage";
import {
  useMockInterviewLanguage,
  type MockInterviewTranslator,
} from "./mock-interview-language-context";
import { SearchableUserSelect } from "./SearchableUserSelect";
import { RecordedInterviewSendPanel } from "./RecordedInterviewSendPanel";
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
import { usePermissions } from "@/hooks/usePermissions";
import { describeApiError } from "@/utils/api-error.utils";
import type {
  InterviewScorecard,
  InterviewScorecardRequest,
  InterviewSession,
  InterviewType,
  InterviewTypeRequest,
  StudentInterview,
} from "@/types/features/mock-interviews";
import { normalizeRole, STUDENT_ROLE } from "@/utils/rbac.utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  MessageSquareText,
  Plus,
  Settings2,
  Users,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

type TypeForm = {
  name: string;
  description: string;
  durationMinutes: string;
};

type SessionRow = InterviewSession | StudentInterview;

type ScheduleForm = {
  interviewTypeId: string;
  studentId: string;
  interviewerId: string;
  startsAt: string;
  timeZone: string;
  meetingUrl: string;
};

const emptyTypeForm = (): TypeForm => ({ name: "", description: "", durationMinutes: "" });
const emptyScheduleForm = (): ScheduleForm => ({
  interviewTypeId: "",
  studentId: "",
  interviewerId: "",
  startsAt: "",
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  meetingUrl: "",
});

const MAX_COMPETENCIES = 20;
const MAX_QUESTIONS = 50;

type Confirmation = {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  action: () => void;
};

function displayTime(value: string, timeZone: string) {
  return `${value.replace("T", " ")} (${timeZone})`;
}

function errorText(error: unknown) {
  return describeApiError(error).message;
}

function parseTypeForm(
  form: TypeForm,
  competencyText: string,
  questionText: string,
  t: MockInterviewTranslator,
): InterviewTypeRequest {
  const competencies = competencyText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [name = "", weight = "", maxScore = "", ...descriptionParts] = line.split("|");
      return {
        name: name.trim(),
        weight: Number(weight.trim()),
        maxScore: Number(maxScore.trim()),
        description: descriptionParts.join("|").trim(),
      };
    });
  const questions = questionText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.lastIndexOf("|");
      return separator < 0
        ? { prompt: line, competencyName: null }
        : {
            prompt: line.slice(0, separator).trim(),
            competencyName: line.slice(separator + 1).trim() || null,
          };
    });

  if (!form.name.trim() || !Number.isInteger(Number(form.durationMinutes))) {
    throw new Error(t("Enter an interview type name and a whole-number duration."));
  }
  if (form.name.trim().length > 120 || form.description.length > 1000) {
    throw new Error(t("Interview type name is limited to 120 characters and description to 1,000."));
  }
  if (Number(form.durationMinutes) < 15 || Number(form.durationMinutes) > 480) {
    throw new Error(t("Duration must be between 15 and 480 minutes."));
  }
  if (competencies.length > MAX_COMPETENCIES) {
    throw new Error(t("Add no more than {count} competencies.", { count: MAX_COMPETENCIES }));
  }
  if (competencies.some((item) => item.name.length > 120 || (item.description?.length ?? 0) > 500)) {
    throw new Error(t("Competency names are limited to 120 characters and descriptions to 500."));
  }
  if (
    competencies.length === 0 ||
    competencies.some(
      (item) =>
        !item.name ||
        !Number.isFinite(item.weight) ||
        item.weight <= 0 ||
        !Number.isInteger(item.maxScore) ||
        item.maxScore < 1,
    )
  ) {
    throw new Error(t("Add at least one valid competency using: name | weight | max score | description."));
  }
  if (questions.length === 0 || questions.some((question) => !question.prompt)) {
    throw new Error(t("Add at least one interview question."));
  }
  if (questions.length > MAX_QUESTIONS) {
    throw new Error(t("Add no more than {count} questions.", { count: MAX_QUESTIONS }));
  }
  if (questions.some((question) => question.prompt.length > 2000 || (question.competencyName?.length ?? 0) > 120)) {
    throw new Error(t("Question text is limited to 2,000 characters and competency names to 120."));
  }

  return {
    name: form.name.trim(),
    description: form.description.trim(),
    durationMinutes: Number(form.durationMinutes),
    competencies,
    questions,
  };
}

export default function MockInterviewsPage() {
  return (
    <MockInterviewLanguageProvider>
      <MockInterviewsContent />
    </MockInterviewLanguageProvider>
  );
}

function MockInterviewsContent() {
  const { t } = useMockInterviewLanguage();
  const queryClient = useQueryClient();
  const { hasPermission, activeRole } = usePermissions();
  const canManage = hasPermission("INTERVIEW_MANAGE");
  const canScore = hasPermission("INTERVIEW_SCORE");
  const studentView = normalizeRole(activeRole) === STUDENT_ROLE;
  const [tab, setTab] = useState<"sessions" | "types" | "schedule" | "availability" | "send">("sessions");
  const [typeForm, setTypeForm] = useState<TypeForm>(emptyTypeForm);
  const [competencyText, setCompetencyText] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [editingType, setEditingType] = useState<InterviewType | null>(null);
  const [scheduleForm, setScheduleForm] = useState<ScheduleForm>(emptyScheduleForm);
  const [editingInterview, setEditingInterview] = useState<InterviewSession | null>(null);
  const [selectedInterviewId, setSelectedInterviewId] = useState<number | null>(null);
  const [formError, setFormError] = useState("");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  const typesQuery = useQuery({
    queryKey: ["mock-interviews", "types"],
    queryFn: mockInterviewApi.getTypes,
    enabled: !studentView,
    retry: false,
  });
  const sessionsQuery = useQuery<SessionRow[]>({
    queryKey: ["mock-interviews", studentView ? "mine" : "sessions"],
    queryFn: async (): Promise<SessionRow[]> => studentView
      ? mockInterviewApi.getMySessions()
      : mockInterviewApi.getSessions(),
    retry: false,
  });
  const recordedMineQuery = useQuery({
    queryKey: ["mock-interviews", "recorded-mine"],
    queryFn: mockInterviewApi.getMyRecordedInterviews,
    enabled: studentView,
    retry: false,
  });
  const studentsQuery = useQuery({
    queryKey: ["mock-interviews", "options", "students"],
    queryFn: mockInterviewApi.getStudents,
    enabled: canManage,
    retry: false,
  });
  const interviewersQuery = useQuery({
    queryKey: ["mock-interviews", "options", "interviewers"],
    queryFn: mockInterviewApi.getInterviewers,
    enabled: canManage,
    retry: false,
  });

  const refreshFeature = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["mock-interviews"] }),
      queryClient.invalidateQueries({ queryKey: ["mock-interviews", "types"] }),
    ]);
  };

  const typeMutation = useMutation({
    mutationFn: async () => {
      const request = parseTypeForm(typeForm, competencyText, questionText, t);
      return editingType
        ? mockInterviewApi.updateType(editingType.id, { ...request, version: editingType.version })
        : mockInterviewApi.createType(request);
    },
    onSuccess: async () => {
      await refreshFeature();
      setEditingType(null);
      setTypeForm(emptyTypeForm());
      setCompetencyText("");
      setQuestionText("");
      setFormError("");
      toast.success(t("Interview type saved."));
    },
    onError: (error: unknown) => setFormError(errorText(error)),
  });

  const scheduleMutation = useMutation({
    mutationFn: () => {
      if (!scheduleForm.interviewTypeId || !scheduleForm.studentId || !scheduleForm.interviewerId
        || !scheduleForm.startsAt || !scheduleForm.timeZone.trim()) {
        throw new Error(t("Complete the interview type, student, interviewer, date, and time zone."));
      }
      const request = {
        interviewTypeId: Number(scheduleForm.interviewTypeId),
        studentId: Number(scheduleForm.studentId),
        interviewerId: Number(scheduleForm.interviewerId),
        version: editingInterview?.version,
        startsAt: scheduleForm.startsAt,
        timeZone: scheduleForm.timeZone.trim(),
        meetingUrl: scheduleForm.meetingUrl.trim(),
      };
      if (scheduleForm.timeZone.trim().length > 64 || scheduleForm.meetingUrl.trim().length > 1000) {
        throw new Error(t("Time zone is limited to 64 characters and meeting URL to 1,000."));
      }
      return editingInterview
        ? mockInterviewApi.updateSchedule(editingInterview.id, request)
        : mockInterviewApi.schedule(request);
    },
    onSuccess: async () => {
      await refreshFeature();
      setScheduleForm(emptyScheduleForm());
      setEditingInterview(null);
      setFormError("");
      setTab("sessions");
      toast.success(t("Interview schedule saved. Participants will receive an in-app notification."));
    },
    onError: (error: unknown) => setFormError(errorText(error)),
  });

  const archiveMutation = useMutation({
    mutationFn: mockInterviewApi.archiveType,
    onSuccess: async () => {
      await refreshFeature();
      toast.success(t("Interview type archived."));
    },
    onError: (error: unknown) => setFormError(errorText(error)),
  });

  const cancelMutation = useMutation({
    mutationFn: mockInterviewApi.cancel,
    onSuccess: async () => {
      await refreshFeature();
      toast.success(t("Interview cancelled."));
    },
    onError: (error: unknown) => setFormError(errorText(error)),
  });

  const startEditingType = (type: InterviewType) => {
    setEditingType(type);
    setTypeForm({
      name: type.name,
      description: type.description ?? "",
      durationMinutes: String(type.durationMinutes),
    });
    setCompetencyText(type.competencies
      .map((item) => `${item.name} | ${item.weight} | ${item.maxScore} | ${item.description ?? ""}`)
      .join("\n"));
    setQuestionText(type.questions
      .map((item) => `${item.prompt}${item.competencyName ? ` | ${item.competencyName}` : ""}`)
      .join("\n"));
    setFormError("");
    setTab("types");
  };

  const sessions = sessionsQuery.data ?? [];
  const studentSessions = sessions.filter((session): session is StudentInterview => "feedbackPublished" in session);
  const types = typesQuery.data ?? [];
  const selectedInterview = sessions.find((session) => session.id === selectedInterviewId);
  const selectedType = selectedInterview && "interviewTypeId" in selectedInterview
    ? types.find((type) => type.id === selectedInterview.interviewTypeId)
    : undefined;
  const scheduledCount = sessions.filter((session) => session.status === "SCHEDULED").length;
  const completedCount = sessions.filter((session) => session.status === "COMPLETED").length;
  const feedbackCount = sessions.filter((session) =>
    "feedbackPublished" in session ? session.feedbackPublished : session.feedbackPublishedAt != null,
  ).length;
  const metrics = studentView
    ? [
        {
          label: "My sessions",
          value: sessionsQuery.isPending || sessionsQuery.isError ? "—" : sessions.length,
          caption: "Practice interviews assigned to you",
          icon: CalendarClock,
        },
        {
          label: "Scheduled",
          value: sessionsQuery.isPending || sessionsQuery.isError ? "—" : scheduledCount,
          caption: "Upcoming practice sessions",
          icon: Users,
        },
        {
          label: "Feedback ready",
          value: sessionsQuery.isPending || sessionsQuery.isError ? "—" : feedbackCount,
          caption: "Published scorecards to review",
          icon: MessageSquareText,
        },
      ]
    : [
        {
          label: "Total sessions",
          value: sessionsQuery.isPending || sessionsQuery.isError ? "—" : sessions.length,
          caption: "Within your tenant",
          icon: CalendarClock,
        },
        {
          label: "Scheduled",
          value: sessionsQuery.isPending || sessionsQuery.isError ? "—" : scheduledCount,
          caption: "Waiting to take place",
          icon: Users,
        },
        {
          label: "Completed",
          value: sessionsQuery.isPending || sessionsQuery.isError ? "—" : completedCount,
          caption: "Ready for review",
          icon: CheckCircle2,
        },
        {
          label: "Interview formats",
          value: typesQuery.isPending || typesQuery.isError ? "—" : types.length,
          caption: "Reusable question sets",
          icon: ClipboardCheck,
        },
      ];

  const handleTypeSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (editingType) {
      setConfirmation({
      title: t("Save interview type changes?"),
      description: t('Update "{name}" with the changes entered? This may affect future sessions using this format.', { name: editingType.name }),
      confirmLabel: t("Save changes"),
        action: () => typeMutation.mutate(),
      });
      return;
    }
    typeMutation.mutate();
  };

  const handleScheduleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    if (editingInterview) {
      setConfirmation({
        title: t("Save schedule changes?"),
        description: t("Update the scheduled interview with {studentName}? Both participants may receive an updated notification.", { studentName: editingInterview.studentName }),
        confirmLabel: t("Save schedule"),
        action: () => scheduleMutation.mutate(),
      });
      return;
    }
    scheduleMutation.mutate();
  };

  const archiveType = (type: InterviewType) => {
    setConfirmation({
      title: t("Archive interview type?"),
      description: t('Archive "{name}"? It will no longer be available for new sessions; existing interview records will be preserved.', { name: type.name }),
      confirmLabel: t("Archive type"),
      destructive: true,
      action: () => {
        setFormError("");
        archiveMutation.mutate(type.id);
      },
    });
  };

  const cancelInterview = (session: InterviewSession) => {
    setConfirmation({
      title: t("Cancel interview?"),
      description: t("Cancel the scheduled interview with {studentName}? This cannot be undone, and the participants will be notified.", { studentName: session.studentName }),
      confirmLabel: t("Cancel interview"),
      destructive: true,
      action: () => {
        setFormError("");
        cancelMutation.mutate(session.id);
      },
    });
  };

  const startEditingSchedule = (session: InterviewSession) => {
    setEditingInterview(session);
    setScheduleForm({
      interviewTypeId: String(session.interviewTypeId),
      studentId: String(session.studentId),
      interviewerId: String(session.interviewerId),
      startsAt: session.startsAt,
      timeZone: session.timeZone,
      meetingUrl: session.meetingUrl ?? "",
    });
    setFormError("");
    setTab("schedule");
  };

  return (
    <MainLayout pathName={{ interviews: t("Mock Interviews") }}>
      <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
        <header className="relative isolate overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-800 via-slate-950 to-black px-6 py-7 text-white shadow-lg sm:px-8 sm:py-9">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-28 z-0 size-80 rounded-full border border-white/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-16 z-0 size-56 rounded-full border border-white/10" />
          <div className="relative z-10 flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-4">
              <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-200">
                {t("Career readiness").toUpperCase()}
              </Badge>
              <div className="space-y-2">
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("Mock Interviews")}</h1>
                <p className="max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
                  {t("Give learners a structured place to practise, receive actionable feedback, and build confidence for real interviews.")}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <MockInterviewLanguageSwitcher />
              {!studentView && (canManage || canScore) && (
                <Button asChild variant="outline" className="rounded-xl border-slate-600 bg-slate-900/60 text-slate-100 hover:bg-slate-800 hover:text-white">
                  <Link to="/interviews/recordings">Recorded interviews</Link>
                </Button>
              )}
                {studentView && (
                  <Button
                    variant="secondary"
                    className="rounded-xl font-semibold"
                    onClick={() => setTab("availability")}
                  >
                    <CalendarClock className="mr-2 size-4" />{t("Find a practice time")}
                  </Button>
                )}
                {!studentView && (canManage || canScore) && (
                  <Button
                    variant="outline"
                    className="rounded-xl border-slate-600 bg-slate-900/60 text-slate-100 hover:bg-slate-800 hover:text-white"
                    onClick={() => setTab("availability")}
                  >
                    <Users className="mr-2 size-4" />{t("Availability & requests")}
                  </Button>
                )}
                {canManage && (
                  <>
                <Button
                  variant="outline"
                  className="rounded-xl border-slate-600 bg-slate-900/60 text-slate-100 hover:bg-slate-800 hover:text-white"
                  onClick={() => setTab("types")}
                >
                  <Settings2 className="mr-2 size-4" />{t("Manage formats")}
                </Button>
                <Button variant="secondary" className="rounded-xl font-semibold" onClick={() => setTab("schedule")}>
                  <Plus className="mr-2 size-4" />{t("Schedule interview")}
                </Button>
                  </>
                )}
            </div>
          </div>
        </header>

        <section aria-label={t("Interview overview")} className={`grid gap-3 ${studentView ? "sm:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4"}`}>
          {metrics.map(({ label, value, caption, icon: Icon }) => (
            <Card key={label} className="rounded-2xl border-slate-200 shadow-sm dark:border-slate-800">
              <CardContent className="flex items-start justify-between gap-4 p-5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-muted-foreground">{t(label)}</p>
                  <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t(caption)}</p>
                </div>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                  <Icon className="size-5" />
                </span>
              </CardContent>
            </Card>
          ))}
        </section>

        {(studentView || canManage || canScore) && <InterviewReminderSettings />}

        <div role="tablist" aria-label={t("Interview workspace")} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl border bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          <Button role="tab" aria-selected={tab === "sessions"} variant={tab === "sessions" ? "default" : "ghost"} className="rounded-lg" onClick={() => setTab("sessions")}>
          <CalendarClock className="mr-2 size-4" />{studentView ? t("My interviews") : t("Sessions")}
          </Button>
          {!studentView && canManage && (
            <>
              <Button role="tab" aria-selected={tab === "types"} variant={tab === "types" ? "default" : "ghost"} className="rounded-lg" onClick={() => setTab("types")}>
                <Settings2 className="mr-2 size-4" />{t("Formats & scorecards")}
              </Button>
              <Button role="tab" aria-selected={tab === "schedule"} variant={tab === "schedule" ? "default" : "ghost"} className="rounded-lg" onClick={() => setTab("schedule")}>
                <Plus className="mr-2 size-4" />{t("Schedule")}
              </Button>
            </>
          )}
          {(studentView || canManage || canScore) && (
            <Button role="tab" aria-selected={tab === "availability"} variant={tab === "availability" ? "default" : "ghost"} className="rounded-lg" onClick={() => setTab("availability")}>
              <Users className="mr-2 size-4" />{studentView ? t("Book a time") : t("Availability & requests")}
            </Button>
          )}
          {!studentView && (canManage || canScore) && (
            <Button role="tab" aria-selected={tab === "send"} variant={tab === "send" ? "default" : "ghost"} className="rounded-lg" onClick={() => setTab("send")}>
              <Plus className="mr-2 size-4" />Send interview
            </Button>
          )}
        </div>

        {formError && <p role="alert" className="rounded-md border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">{formError}</p>}

        {tab === "sessions" && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">{studentView ? t("Your interview schedule") : t("Session queue")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {studentView ? t("Keep track of upcoming practice and published feedback.") : t("Review scheduled sessions and follow up on scorecards.")}
                </p>
              </div>
              {!sessionsQuery.isPending && !sessionsQuery.isError && (
                <Badge variant="outline" className="rounded-full border-slate-300 px-3 py-1 text-slate-700 dark:border-slate-700 dark:text-slate-200">
                  {sessions.length} {t(sessions.length === 1 ? "session" : "sessions")}
                </Badge>
              )}
            </div>
            {sessionsQuery.isPending ? (
              <Card className="rounded-2xl"><CardContent className="py-12 text-center text-sm text-muted-foreground" role="status">{t("Loading interview sessions…")}</CardContent></Card>
            ) : sessionsQuery.isError ? (
              <Card className="rounded-2xl"><CardContent role="alert" className="p-6 text-sm">
                <p>{t("Interview sessions could not be loaded: {error}", { error: errorText(sessionsQuery.error) })}</p>
                <Button className="mt-4 rounded-lg" variant="outline" onClick={() => void sessionsQuery.refetch()}>{t("Retry")}</Button>
              </CardContent></Card>
            ) : sessions.length === 0 ? (
              <Card className="rounded-2xl border-dashed shadow-none"><CardContent className="flex min-h-64 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
                <span className="grid size-14 place-items-center rounded-2xl border bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
                  <CalendarClock className="size-6" />
                </span>
                <p className="text-lg font-semibold">{t("No interviews yet")}</p>
                <p className="max-w-md text-sm leading-6 text-muted-foreground">
                  {studentView ? t("Scheduled interviews will appear here.") : t("Create an interview type and schedule the first session.")}
                </p>
                {studentView && <Button className="mt-1 rounded-xl" variant="outline" onClick={() => setTab("availability")}>
                  {t("Find an available time")}
                </Button>}
                {canManage && <Button className="mt-1 rounded-xl" onClick={() => setTab(types.length ? "schedule" : "types")}>
                  <Plus className="mr-2 size-4" />{types.length ? t("Schedule an interview") : t("Create an interview format")}
                </Button>}
              </CardContent></Card>
            ) : (
              <div className="overflow-x-auto rounded-2xl border bg-card shadow-sm">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="bg-slate-100/80 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                    <tr>{(studentView ? ["Interview", "Interviewer", "Date & time", "Status", "Feedback"] : ["Interview", "Student", "Interviewer", "Date & time", "Status", "Actions"]).map((label) => <th key={label} className="px-4 py-3 font-medium">{t(label)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {sessions.map((session) => (
                        <tr key={session.id} className="border-t transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-900/50">
                          <td className="px-4 py-4 font-medium">{session.interviewTypeName}</td>
                          {!studentView && <td className="px-4 py-4">{(session as InterviewSession).studentName}</td>}
                          <td className="px-4 py-4">{session.interviewerName}</td>
                          <td className="px-4 py-4 tabular-nums">{displayTime(session.startsAt, session.timeZone)}</td>
                          <td className="px-4 py-4"><Badge variant="outline" className="rounded-full border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">{t(session.status)}</Badge></td>
                          {studentView ? (
                            <td className="px-4 py-4">
                              <Link className="inline-flex items-center gap-1 font-medium underline underline-offset-4" to={`/student/interviews/${session.id}`}>
                                {(session as StudentInterview).feedbackPublished ? t("View feedback") : t("View details")}
                              </Link>
                            </td>
                          ) : (
                            <td className="px-4 py-4">
                              <div className="flex flex-wrap gap-2">
                                {canScore && <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setSelectedInterviewId(session.id)}>
                                  <ClipboardCheck className="mr-1.5 size-4" />{t("Scorecard")}
                                </Button>}
                                {!canScore && <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setSelectedInterviewId(session.id)}>{t("Details")}</Button>}
                                {canManage && session.status === "SCHEDULED" && <>
                                  <Button size="sm" variant="outline" className="rounded-lg" onClick={() => startEditingSchedule(session as InterviewSession)}>{t("Reschedule")}</Button>
                                  <Button size="sm" variant="outline" className="rounded-lg" disabled={cancelMutation.isPending} onClick={() => cancelInterview(session as InterviewSession)}>{t("Cancel")}</Button>
                                </>}
                              </div>
                            </td>
                          )}
                        </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {selectedInterviewId !== null && !studentView && (
              <ScorecardPanel
                key={selectedInterviewId}
                interviewId={selectedInterviewId}
                session={selectedInterview}
                type={selectedType}
                onClose={() => setSelectedInterviewId(null)}
                refreshFeature={refreshFeature}
                requestConfirmation={(nextConfirmation) => setConfirmation(nextConfirmation)}
              />
            )}
            {studentView && (
              <Card className="rounded-2xl">
                <CardHeader><CardTitle>Recorded interviews assigned to you</CardTitle><CardDescription>Open an assignment to review its questions and record your answers.</CardDescription></CardHeader>
                <CardContent className="space-y-3">
                  {recordedMineQuery.isPending ? <p role="status" className="text-sm text-muted-foreground">Loading assignments…</p>
                    : recordedMineQuery.isError ? <div role="alert" className="space-y-2 text-sm"><p>Could not load recorded interview assignments.</p><Button size="sm" variant="outline" onClick={() => void recordedMineQuery.refetch()}>Retry</Button></div>
                      : recordedMineQuery.data?.length ? recordedMineQuery.data.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"><div><p className="font-medium">{item.interviewTypeName}</p><p className="text-sm text-muted-foreground">{item.feedbackPublished ? "Feedback available" : item.status === "SUBMITTED" ? item.videoAvailable ? "Submitted · awaiting reviewer feedback" : "Video removed · submission remains on record" : item.status === "EXPIRED" ? "Expired" : "Answer by recording a video"}</p></div>{(item.status !== "EXPIRED" || item.feedbackPublished) && <Button size="sm" variant="outline" asChild><Link to={`/student/interviews/recorded/${item.id}`}>{item.feedbackPublished ? "View feedback" : item.status === "SUBMITTED" ? "View submission" : "Open interview"}</Link></Button>}</div>)
                        : <p className="text-sm text-muted-foreground">No recorded interviews have been assigned to you.</p>}
                </CardContent>
              </Card>
            )}
            {studentView && <InterviewProgressPanel sessions={studentSessions} />}
          </section>
        )}

        {tab === "availability" && (studentView || canManage || canScore) && (
          <InterviewAvailabilityWorkspace
            studentView={studentView}
            canManage={canManage}
            canScore={canScore}
            types={types}
            interviewers={interviewersQuery.data ?? []}
            interviewersLoading={interviewersQuery.isPending}
          />
        )}

        {tab === "send" && !studentView && (canManage || canScore) && <RecordedInterviewSendPanel />}

        {tab === "types" && canManage && (
          <section className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle>{t("Interview formats")}</CardTitle>
                <CardDescription>{t("Reusable structures keep every practice session consistent.")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {typesQuery.isPending ? <p role="status">{t("Loading interview types…")}</p>
                  : typesQuery.isError ? <div role="alert" className="space-y-2 text-sm"><p>{errorText(typesQuery.error)}</p><Button variant="outline" onClick={() => void typesQuery.refetch()}>{t("Retry")}</Button></div>
                    : types.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{t("No interview types configured yet. Create a format to start scheduling sessions.")}</p>
                      : types.map((type) => (
                        <article key={type.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-background p-4 transition-shadow hover:shadow-sm">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="font-semibold">{type.name}</h2>
                              <Badge variant="outline" className="rounded-full border-slate-300 text-xs dark:border-slate-700">{t("Active")}</Badge>
                            </div>
                            <p className="mt-2 text-sm text-muted-foreground">{type.durationMinutes} {t("minutes")} · {type.competencies.length} {t("competencies")} · {type.questions.length} {t("questions")}</p>
                            {type.description && <p className="mt-1.5 max-w-xl text-sm leading-5 text-muted-foreground">{type.description}</p>}
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="outline" className="rounded-lg" onClick={() => startEditingType(type)}>{t("Edit")}</Button>
                            <Button size="sm" variant="outline" className="rounded-lg" disabled={archiveMutation.isPending} onClick={() => archiveType(type)}>{t("Archive")}</Button>
                          </div>
                        </article>
                      ))}
              </CardContent>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader>
                <CardTitle>{editingType ? t("Edit interview type") : t("Create interview type")}</CardTitle>
                <CardDescription>{t("Define the competencies and questions used in each scorecard.")}</CardDescription>
              </CardHeader>
              <CardContent>
                <form className="space-y-4" onSubmit={handleTypeSubmit}>
                  <label className="grid gap-1.5 text-sm font-medium">{t("Name")}
                    <Input required maxLength={120} value={typeForm.name} onChange={(event) => setTypeForm({ ...typeForm, name: event.target.value })} />
                    <CharacterCount value={typeForm.name} max={120} t={t} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">{t("Description")}
                    <Textarea maxLength={1000} rows={2} value={typeForm.description} onChange={(event) => setTypeForm({ ...typeForm, description: event.target.value })} />
                    <CharacterCount value={typeForm.description} max={1000} t={t} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">{t("Duration in minutes")}
                    <Input required type="number" min={15} max={480} step={1} value={typeForm.durationMinutes} onChange={(event) => setTypeForm({ ...typeForm, durationMinutes: event.target.value })} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">{t("Competencies")}
                    <Textarea required rows={4} value={competencyText} onChange={(event) => setCompetencyText(event.target.value)} placeholder={t("One per line: name | weight | max score | description")} />
                    <span className="text-xs font-normal text-muted-foreground">
                      {t("Maximum {count} competencies. Name: 120 characters; description: 500 characters.", { count: MAX_COMPETENCIES })}
                    </span>
                    <CharacterCount value={competencyText} t={t} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">{t("Question set")}
                    <Textarea required rows={4} value={questionText} onChange={(event) => setQuestionText(event.target.value)} placeholder={t("One question per line; optionally append | competency name")} />
                    <span className="text-xs font-normal text-muted-foreground">
                      {t("Maximum {count} questions. Each question: up to 2,000 characters; competency name: 120.", { count: MAX_QUESTIONS })}
                    </span>
                    <CharacterCount value={questionText} t={t} />
                  </label>
                  {typesQuery.isError && <p role="alert" className="text-sm">{errorText(typesQuery.error)}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={typeMutation.isPending || archiveMutation.isPending}>{typeMutation.isPending ? t("Saving…") : editingType ? t("Save changes") : t("Create type")}</Button>
                    {editingType && <Button type="button" variant="outline" onClick={() => {
                      setEditingType(null);
                      setTypeForm(emptyTypeForm());
                      setCompetencyText("");
                      setQuestionText("");
                    }}>{t("Discard changes")}</Button>}
                  </div>
                </form>
              </CardContent>
            </Card>
          </section>
        )}

        {tab === "schedule" && canManage && (
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle>{editingInterview ? t("Reschedule interview") : t("Schedule an interview")}</CardTitle>
              <CardDescription>{t("Choose participants and a time. Both participants receive an in-app notification.")}</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="grid gap-4 md:grid-cols-2" onSubmit={handleScheduleSubmit}>
                <label className="grid gap-1.5 text-sm font-medium">{t("Interview type")}
                  <select required className="h-10 rounded-md border bg-background px-3" value={scheduleForm.interviewTypeId} onChange={(event) => setScheduleForm({ ...scheduleForm, interviewTypeId: event.target.value })}>
                    <option value="">{t("Select a type")}</option>{types.map((type) => <option key={type.id} value={type.id}>{type.name} · {type.durationMinutes} {t("minutes")}</option>)}
                  </select>
                </label>
                <SearchableUserSelect
                  label={t("Student")}
                  users={studentsQuery.data ?? []}
                  value={scheduleForm.studentId}
                  onChange={(studentId) => setScheduleForm({ ...scheduleForm, studentId })}
                  placeholder={t("Select a student")}
                  searchPlaceholder={t("Search by name or email…")}
                  noResultsLabel={t("No matching people found.")}
                  loadingLabel={t("Searching people…")}
                  loading={studentsQuery.isPending}
                />
                <SearchableUserSelect
                  label={t("Interviewer")}
                  users={interviewersQuery.data ?? []}
                  value={scheduleForm.interviewerId}
                  onChange={(interviewerId) => setScheduleForm({ ...scheduleForm, interviewerId })}
                  placeholder={t("Select an interviewer")}
                  searchPlaceholder={t("Search by name or email…")}
                  noResultsLabel={t("No matching people found.")}
                  loadingLabel={t("Searching people…")}
                  loading={interviewersQuery.isPending}
                />
                <label className="grid gap-1.5 text-sm font-medium">{t("Local date and time")}
                  <Input required type="datetime-local" value={scheduleForm.startsAt} onChange={(event) => setScheduleForm({ ...scheduleForm, startsAt: event.target.value })} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">{t("IANA time zone")}
                  <Input required maxLength={64} value={scheduleForm.timeZone} onChange={(event) => setScheduleForm({ ...scheduleForm, timeZone: event.target.value })} placeholder="Region/City" />
                  <CharacterCount value={scheduleForm.timeZone} max={64} t={t} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">{t("External meeting URL (optional)")}
                  <Input type="url" maxLength={1000} value={scheduleForm.meetingUrl} onChange={(event) => setScheduleForm({ ...scheduleForm, meetingUrl: event.target.value })} placeholder="https://" />
                  <CharacterCount value={scheduleForm.meetingUrl} max={1000} t={t} />
                </label>
                {(studentsQuery.isError || interviewersQuery.isError || typesQuery.isError) && (
                  <p role="alert" className="md:col-span-2 text-sm">
                    {t("Scheduling options could not be loaded: {error}", { error: errorText(studentsQuery.error ?? interviewersQuery.error ?? typesQuery.error) })}
                  </p>
                )}
                <div className="flex flex-col gap-3 border-t pt-4 md:col-span-2 sm:flex-row sm:items-center">
                  <Button className="rounded-xl" disabled={scheduleMutation.isPending || !types.length || studentsQuery.isPending || interviewersQuery.isPending}>
                    {scheduleMutation.isPending ? t("Saving…") : editingInterview ? t("Save schedule") : t("Confirm schedule")}
                  </Button>
                  {editingInterview && <Button type="button" variant="outline" className="rounded-xl" onClick={() => {
                    setEditingInterview(null);
                    setScheduleForm(emptyScheduleForm());
                  }}>{t("Discard changes")}</Button>}
                  <span className="text-xs leading-5 text-muted-foreground sm:ml-auto">{t("Reminders are queued for the 24-hour window before the session.")}</span>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {tab !== "sessions" && !canManage && (
          <Card><CardContent className="p-6 text-sm text-muted-foreground">{t("This action is not available for your role.")}</CardContent></Card>
        )}
      </div>
      <Dialog
        open={confirmation !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmation(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirmation?.title}</DialogTitle>
            <DialogDescription>{confirmation?.description}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmation(null)}>
              {t("Go back")}
            </Button>
            <Button
              type="button"
              variant={confirmation?.destructive ? "destructive" : "default"}
              onClick={() => {
                const action = confirmation?.action;
                setConfirmation(null);
                action?.();
              }}
            >
              {confirmation?.confirmLabel ?? t("Confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
}

function ScorecardPanel({
  interviewId,
  session,
  type,
  onClose,
  refreshFeature,
  requestConfirmation,
}: {
  interviewId: number;
  session: InterviewSession | StudentInterview | undefined;
  type: InterviewType | undefined;
  onClose: () => void;
  refreshFeature: () => Promise<void>;
  requestConfirmation: (confirmation: Confirmation) => void;
}) {
  const { t } = useMockInterviewLanguage();
  const queryClient = useQueryClient();
  const scorecardQuery = useQuery({
    queryKey: ["mock-interviews", "scorecard", interviewId],
    queryFn: () => mockInterviewApi.getScorecard(interviewId),
    retry: false,
  });
  if (scorecardQuery.isPending) {
    return <Card><CardContent className="p-6 text-sm" role="status">{t("Loading scorecard…")}</CardContent></Card>;
  }
  if (scorecardQuery.isError || !scorecardQuery.data) {
    return <Card><CardContent className="space-y-3 p-6" role="alert">
      <p>{t("Scorecard could not be loaded: {error}", { error: errorText(scorecardQuery.error) })}</p>
      <div className="flex gap-2"><Button variant="outline" onClick={() => void scorecardQuery.refetch()}>{t("Retry")}</Button><Button variant="outline" onClick={onClose}>{t("Close")}</Button></div>
    </CardContent></Card>;
  }
  return (
    <ScorecardEditor
      key={`${interviewId}-${scorecardQuery.data.version}`}
      scorecard={scorecardQuery.data}
      session={session}
      type={type}
      onClose={onClose}
      refreshFeature={refreshFeature}
      requestConfirmation={requestConfirmation}
      refreshScorecard={() => queryClient.invalidateQueries({ queryKey: ["mock-interviews", "scorecard", interviewId] })}
    />
  );
}

function ScorecardEditor({
  scorecard,
  session,
  type,
  onClose,
  refreshFeature,
  requestConfirmation,
  refreshScorecard,
}: {
  scorecard: InterviewScorecard;
  session: InterviewSession | StudentInterview | undefined;
  type: InterviewType | undefined;
  onClose: () => void;
  refreshFeature: () => Promise<void>;
  requestConfirmation: (confirmation: Confirmation) => void;
  refreshScorecard: () => Promise<void>;
}) {
  const { t } = useMockInterviewLanguage();
  const [privateNotes, setPrivateNotes] = useState(scorecard.privateNotes ?? "");
  const [overallFeedback, setOverallFeedback] = useState(scorecard.overallFeedback ?? "");
  const [recommendation, setRecommendation] = useState(scorecard.recommendation ?? "");
  const [scores, setScores] = useState<Record<number, { score: string; feedback: string }>>(() =>
    Object.fromEntries(scorecard.scores.map((item) => [
      item.competencyId,
      { score: item.score == null ? "" : String(item.score), feedback: item.feedback ?? "" },
    ])),
  );
  const [actionError, setActionError] = useState("");
  const saveMutation = useMutation({
    mutationFn: (submit: boolean) => {
      const request: InterviewScorecardRequest = {
        version: scorecard.version,
        privateNotes,
        overallFeedback,
        recommendation,
        submit,
        scores: scorecard.scores.map((item) => ({
          competencyId: item.competencyId,
          score: scores[item.competencyId]?.score === "" ? null : Number(scores[item.competencyId]?.score),
          feedback: scores[item.competencyId]?.feedback ?? "",
        })),
      };
      return mockInterviewApi.saveScorecard(scorecard.interviewId, request);
    },
    onSuccess: async () => {
      await Promise.all([refreshScorecard(), refreshFeature()]);
      setActionError("");
      toast.success(t("Scorecard saved."));
    },
    onError: (error: unknown) => setActionError(errorText(error)),
  });
  const publishMutation = useMutation({
    mutationFn: () => mockInterviewApi.publishFeedback(scorecard.interviewId),
    onSuccess: async () => {
      await Promise.all([refreshScorecard(), refreshFeature()]);
      setActionError("");
      toast.success(t("Feedback published to the student."));
    },
    onError: (error: unknown) => setActionError(errorText(error)),
  });
  const locked = scorecard.submittedAt != null;

  return (
    <div className="space-y-4">
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div><CardTitle>{t("Interview scorecard")}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{session && "studentName" in session ? session.studentName : ""} · {session ? displayTime(session.startsAt, session.timeZone) : ""}</p></div>
        <Button variant="outline" onClick={onClose}>{t("Close")}</Button>
      </CardHeader>
      <CardContent className="space-y-5">
        {actionError && <p role="alert" className="rounded-md border p-3 text-sm">{actionError}</p>}
        {type && <section className="rounded-lg border bg-slate-50 p-4 dark:bg-slate-900/50">
          <h3 className="mb-2 font-medium">{t("Question set")}</h3>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {type.questions.map((question) => <li key={question.id}>{question.prompt}{question.competencyName ? <span className="ml-2 text-muted-foreground">· {question.competencyName}</span> : null}</li>)}
          </ol>
        </section>}
        <div className="grid gap-4 lg:grid-cols-2">
          {scorecard.scores.map((item) => (
            <section key={item.competencyId} className="space-y-3 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium">{item.competencyName}</h3>
                <span className="text-xs text-muted-foreground">{t("Weight")} {item.weight} · {t("Max")} {item.maxScore}</span>
              </div>
              <label className="grid gap-1 text-sm">{t("Score")}
                <Input type="number" min={0} max={item.maxScore} step="0.01" disabled={locked} value={scores[item.competencyId]?.score ?? ""} onChange={(event) => setScores((current) => ({ ...current, [item.competencyId]: { ...current[item.competencyId], score: event.target.value, feedback: current[item.competencyId]?.feedback ?? "" } }))} />
              </label>
              <label className="grid gap-1 text-sm">{t("Published criterion feedback")}
                <Textarea rows={2} maxLength={2000} disabled={locked} value={scores[item.competencyId]?.feedback ?? ""} onChange={(event) => setScores((current) => ({ ...current, [item.competencyId]: { ...current[item.competencyId], score: current[item.competencyId]?.score ?? "", feedback: event.target.value } }))} />
                <CharacterCount value={scores[item.competencyId]?.feedback ?? ""} max={2000} t={t} />
              </label>
            </section>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">{t("Private interviewer notes")}
            <Textarea rows={4} maxLength={10000} disabled={locked} value={privateNotes} onChange={(event) => setPrivateNotes(event.target.value)} />
            <span className="text-xs font-normal text-muted-foreground">{t("Never included in student feedback.")}</span>
            <CharacterCount value={privateNotes} max={10000} t={t} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">{t("Overall feedback")}
            <Textarea rows={4} maxLength={5000} disabled={locked} value={overallFeedback} onChange={(event) => setOverallFeedback(event.target.value)} />
            <CharacterCount value={overallFeedback} max={5000} t={t} />
          </label>
        </div>
        <label className="grid max-w-xl gap-1.5 text-sm font-medium">{t("Recommendation")}
          <Input maxLength={40} disabled={locked} value={recommendation} onChange={(event) => setRecommendation(event.target.value)} placeholder={t("Recommendation for the candidate")} />
          <CharacterCount value={recommendation} max={40} t={t} />
        </label>
        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
          {!locked && <>
            <Button variant="outline" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate(false)}>{saveMutation.isPending ? t("Saving…") : t("Save draft")}</Button>
            <Button disabled={saveMutation.isPending} onClick={() => requestConfirmation({
              title: t("Submit and lock scorecard?"),
              description: t("After submission, this scorecard cannot be edited. Make sure all scores and feedback are correct."),
              confirmLabel: t("Submit scorecard"),
              action: () => saveMutation.mutate(true),
            })}>{saveMutation.isPending ? t("Submitting…") : t("Submit scorecard")}</Button>
          </>}
          {locked && scorecard.publishedAt == null && <Button disabled={publishMutation.isPending} onClick={() => requestConfirmation({
            title: t("Publish feedback to student?"),
            description: t("The student will be able to see the overall and criterion feedback. Private interviewer notes will remain hidden."),
            confirmLabel: t("Publish feedback"),
            action: () => publishMutation.mutate(),
          })}>
            {publishMutation.isPending ? t("Publishing…") : t("Publish feedback")}
          </Button>}
          {scorecard.publishedAt && <Badge variant="outline" className="border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-200">{t("Published")}</Badge>}
          {scorecard.submittedAt && <span className="text-sm text-muted-foreground">{t("Scorecard locked after submission.")}</span>}
        </div>
      </CardContent>
    </Card>
    {scorecard.publishedAt != null && (
      <InterviewActionPlanPanel interviewId={scorecard.interviewId} studentView={false} />
    )}
    </div>
  );
}

function CharacterCount({ value, max, t }: { value: string; max?: number; t: MockInterviewTranslator }) {
  return (
    <span className="text-right text-xs font-normal text-muted-foreground" aria-live="polite">
      {value.length.toLocaleString()} {max === undefined ? t("characters") : `/ ${max.toLocaleString()} ${t("characters")}`}
    </span>
  );
}
