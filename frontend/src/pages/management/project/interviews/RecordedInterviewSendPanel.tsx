import { mockInterviewApi, type RecordedInterviewQuestionOption } from "@/api/features/mock-interviews.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { describeApiError } from "@/utils/api-error.utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Check, CircleAlert, Mail, Plus, Search, Trash2, Users, X } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import type { InterviewUserOption } from "@/types/features/mock-interviews";

const MAX_RECIPIENTS_PER_INVITATION = 100;

type SelectedQuestion = {
  key: string;
  questionBankId?: number;
  prompt: string;
  sourceLabel: string;
};

function dateTimeLocalValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function questionTypeLabel(type: RecordedInterviewQuestionOption["type"]) {
  switch (type) {
    case "MULTIPLE_CHOICE":
      return "Multiple choice";
    case "ESSAY":
      return "Essay";
    case "CODING":
      return "Coding";
  }
}

function questionPromptPreview(question: RecordedInterviewQuestionOption) {
  if (question.type !== "MULTIPLE_CHOICE" || question.options.length === 0) return question.content;
  return `${question.content}\n\nAnswer choices:\n${question.options.map((option, index) => `${index + 1}. ${option}`).join("\n")}`;
}

export function RecordedInterviewSendPanel() {
  const queryClient = useQueryClient();
  const [channel, setChannel] = useState<"system" | "email">("system");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState(() => dateTimeLocalValue(new Date(Date.now() + 5 * 60_000)));
  const [expiresAt, setExpiresAt] = useState(() => dateTimeLocalValue(new Date(Date.now() + 7 * 24 * 60 * 60_000)));
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [violationLimit, setViolationLimit] = useState(5);
  const [selectedUsers, setSelectedUsers] = useState<InterviewUserOption[]>([]);
  const [emailInput, setEmailInput] = useState("");
  const [recipientSearch, setRecipientSearch] = useState("");
  const [recipientPage, setRecipientPage] = useState(0);
  const [reviewerSearch, setReviewerSearch] = useState("");
  const [reviewerPage, setReviewerPage] = useState(0);
  const [selectedReviewer, setSelectedReviewer] = useState<InterviewUserOption | null>(null);
  const [questionSearch, setQuestionSearch] = useState("");
  const [customQuestion, setCustomQuestion] = useState("");
  const [selectedQuestions, setSelectedQuestions] = useState<SelectedQuestion[]>([]);
  const [validationMessage, setValidationMessage] = useState("");
  const deferredSearch = useDeferredValue(questionSearch);
  const deferredRecipientSearch = useDeferredValue(recipientSearch);
  const deferredReviewerSearch = useDeferredValue(reviewerSearch);
  const questionQuery = useQuery({
    queryKey: ["mock-interviews", "question-library", deferredSearch],
    queryFn: () => mockInterviewApi.searchRecordedInterviewQuestionLibrary(deferredSearch),
    retry: false,
  });
  const recipientsQuery = useQuery({
    queryKey: ["mock-interviews", "recorded-recipients", deferredRecipientSearch, recipientPage],
    queryFn: () => mockInterviewApi.getRecordedInterviewRecipients(deferredRecipientSearch, recipientPage),
    retry: false,
  });
  const reviewersQuery = useQuery({
    queryKey: ["mock-interviews", "recorded-reviewers", deferredReviewerSearch, reviewerPage],
    queryFn: () => mockInterviewApi.getRecordedInterviewReviewers(deferredReviewerSearch, reviewerPage),
    retry: false,
  });
  const addresses = useMemo(
    () => [...new Set(emailInput.split(/[\n,;]+/).map((value) => value.trim()).filter(Boolean))],
    [emailInput],
  );
  const hasInvalidEmail = addresses.some((email) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email));
  const selectedIds = useMemo(
    () => new Set(selectedQuestions.flatMap((item) => item.questionBankId == null ? [] : [item.questionBankId])),
    [selectedQuestions],
  );
  const visibleStudents = recipientsQuery.data?.content ?? [];
  const selectedStudentIds = useMemo(
    () => new Set(selectedUsers.map((user) => user.id)),
    [selectedUsers],
  );
  const selectedVisibleCount = visibleStudents.filter((user) => selectedStudentIds.has(user.id)).length;
  const visiblePageSelected = visibleStudents.length > 0 && selectedVisibleCount === visibleStudents.length;

  function showValidationMessage(message: string) {
    setValidationMessage(message);
    toast.error("Please check the invitation", { description: message });
  }

  const sendMutation = useMutation({
    mutationFn: () => {
      if (!title.trim()) throw new Error("Enter a clear title for this interview invitation.");
      if (title.trim().length > 120) throw new Error("The invitation title must be 120 characters or fewer.");
      const startInstant = new Date(startsAt).getTime();
      const expiryInstant = new Date(expiresAt).getTime();
      if (!Number.isFinite(startInstant) || startInstant < Date.now() - 30_000) {
        throw new Error("Choose a start time that is now or later.");
      }
      if (!Number.isFinite(expiryInstant) || expiryInstant <= startInstant) {
        throw new Error("The invitation expiry must be after its start time.");
      }
      if (selectedQuestions.length === 0) throw new Error("Add at least one question before sending.");
      if (selectedQuestions.length > 50) throw new Error("An interview can contain at most 50 questions.");
      if (channel === "system" && selectedUsers.length === 0) throw new Error("Select at least one student.");
      if (channel === "system" && selectedUsers.length > MAX_RECIPIENTS_PER_INVITATION) {
        throw new Error(`Send no more than ${MAX_RECIPIENTS_PER_INVITATION} student invitations per batch.`);
      }
      if (channel === "email" && addresses.length === 0) throw new Error("Enter at least one recipient email.");
      if (channel === "email" && (hasInvalidEmail || addresses.length > 100)) {
        throw new Error(addresses.length > 100
          ? "A batch can contain at most 100 email addresses."
          : "Check the format of each email address.");
      }
      return mockInterviewApi.createQuestionBasedRecordedInterviewInvitations({
        title: title.trim(),
        startsAt: new Date(startsAt).toISOString(),
        expiresAt: new Date(expiresAt).toISOString(),
        durationMinutes,
        violationLimit,
        questions: selectedQuestions.map(({ questionBankId, prompt }) => questionBankId == null
          ? { prompt }
          : { questionBankId }),
        recipients: channel === "system"
          ? selectedUsers.map((user) => ({ userId: user.id }))
          : addresses.map((email) => ({ email })),
        reviewerUserId: selectedReviewer?.id,
      });
    },
    onSuccess: async (result) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded"] }),
        queryClient.invalidateQueries({ queryKey: ["mock-interviews", "recorded-mine"] }),
      ]);
      toast.success("Interview invitations sent", {
        description: `${result.length} invitation(s) created successfully.`,
      });
      setTitle("");
      setSelectedUsers([]);
      setSelectedReviewer(null);
      setReviewerSearch("");
      setReviewerPage(0);
      setEmailInput("");
      setSelectedQuestions([]);
      setCustomQuestion("");
      setValidationMessage("");
      setStep(1);
    },
    onError: (error: unknown) => showValidationMessage(describeApiError(error).message),
  });

  function addBankQuestion(question: RecordedInterviewQuestionOption) {
    if (selectedIds.has(question.id)) return;
    setSelectedQuestions((current) => [...current, {
      key: `bank-${question.id}`,
      questionBankId: question.id,
      prompt: questionPromptPreview(question),
      sourceLabel: `Question library · ${questionTypeLabel(question.type)} · ${question.topic || question.difficulty}`,
    }]);
    setValidationMessage("");
  }

  function addCustomQuestion() {
    const prompt = customQuestion.trim();
    if (!prompt) {
      showValidationMessage("Enter the custom question before adding it.");
      return;
    }
    if (prompt.length > 2000) {
      showValidationMessage("A custom question must be 2,000 characters or fewer.");
      return;
    }
    setSelectedQuestions((current) => [...current, {
      key: `custom-${crypto.randomUUID()}`,
      prompt,
      sourceLabel: "Custom question",
    }]);
    setCustomQuestion("");
    setValidationMessage("");
  }

  function toggleVisibleStudents() {
    if (visiblePageSelected) {
      setSelectedUsers((current) => current.filter((user) => !visibleStudents.some((item) => item.id === user.id)));
      return;
    }

    const newStudents = visibleStudents.filter((user) => !selectedStudentIds.has(user.id));
    if (selectedUsers.length + newStudents.length > MAX_RECIPIENTS_PER_INVITATION) {
      showValidationMessage(`An invitation batch can include up to ${MAX_RECIPIENTS_PER_INVITATION} students. Remove some selected students before adding this page.`);
      return;
    }
    setSelectedUsers((current) => [...current, ...newStudents]);
    setValidationMessage("");
  }

  function continueToNextStep() {
    setValidationMessage("");
    if (step === 1) {
      if (!title.trim()) {
        showValidationMessage("Enter a clear title for this interview invitation.");
        return;
      }
      if (selectedQuestions.length === 0) {
        showValidationMessage("Add at least one question before choosing recipients.");
        return;
      }
      setStep(2);
      return;
    }
    if (channel === "system" && selectedUsers.length === 0) {
      showValidationMessage("Select at least one student.");
      return;
    }
    if (channel === "email" && addresses.length === 0) {
      showValidationMessage("Enter at least one recipient email.");
      return;
    }
    if (channel === "email" && (hasInvalidEmail || addresses.length > 100)) {
      showValidationMessage(addresses.length > 100
        ? "A batch can contain at most 100 email addresses."
        : "Check the format of each email address.");
      return;
    }
    setStep(3);
  }

  return (
    <Card className="overflow-hidden rounded-3xl border-slate-200 shadow-sm dark:border-slate-800">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button size="sm" variant="ghost" className="-ml-2 transition-transform duration-200 hover:-translate-x-0.5 motion-reduce:transition-none" asChild>
            <Link to="/mock-interviews"><ArrowLeft className="mr-2 size-4" />Back to interviews</Link>
          </Button>
          <Button size="sm" variant="outline" className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm motion-reduce:transition-none" asChild>
            <Link to="/mock-interviews/recordings"><Users className="mr-2 size-4" />View invitations</Link>
          </Button>
        </div>
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl border bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <Users className="size-5" />
          </span>
          <div className="space-y-1">
            <CardTitle className="text-xl sm:text-2xl">Create interview invitation</CardTitle>
            <CardDescription>
              Choose any active question type from the shared library or add your own. Students answer on camera;
              multiple-choice options are included without answer keys, and coding questions are answered verbally.
              Questions are copied into an immutable snapshot for this invitation.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <ol aria-label="Invitation setup progress" className="grid gap-2 sm:grid-cols-3">
          {[
            ["1", "Interview details"],
            ["2", "Recipients and reviewer"],
            ["3", "Review and send"],
          ].map(([number, label], index) => {
            const stepNumber = (index + 1) as 1 | 2 | 3;
            const current = step === stepNumber;
            const complete = step > stepNumber;
            return (
              <li
                key={number}
                aria-current={current ? "step" : undefined}
                className={`flex items-center gap-3 rounded-xl border p-3 text-sm transition-all duration-200 motion-reduce:transition-none ${current ? "border-slate-900 bg-slate-50 text-slate-950 shadow-sm dark:border-slate-100 dark:bg-slate-900 dark:text-slate-50" : complete ? "border-slate-300 bg-slate-50/70 text-slate-700 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-200" : "text-muted-foreground"}`}
              >
                <span className={`grid size-8 shrink-0 place-items-center rounded-full border text-xs font-semibold ${current ? "border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900" : "border-slate-300 bg-background dark:border-slate-700"}`}>
                  {complete ? <Check className="size-4" aria-hidden="true" /> : number}
                </span>
                <span className="font-medium">{label}</span>
              </li>
            );
          })}
        </ol>

        {step === 1 && <div key="step-1" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none">
        <label className="grid gap-1.5 text-sm font-medium">
          Invitation title
          <Input
            required
            maxLength={120}
            aria-invalid={!title.trim() && validationMessage.toLocaleLowerCase().includes("title")}
            aria-describedby="invitation-title-hint"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Java backend practice interview"
          />
          <span id="invitation-title-hint" className="text-xs font-normal text-muted-foreground" aria-live="polite">{title.length}/120 characters</span>
        </label>

        <section className="grid gap-4 rounded-2xl border bg-slate-50/60 p-4 dark:bg-slate-900/30 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">
            Invitation opens
            <Input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Invitation expires
            <Input type="datetime-local" min={startsAt} value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Interview duration (minutes)
            <Input type="number" min={5} max={180} value={durationMinutes} onChange={(event) => setDurationMinutes(Number(event.target.value))} />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Stop after violations
            <select className="h-10 rounded-md border bg-background px-3 text-sm font-normal" value={violationLimit} onChange={(event) => setViolationLimit(Number(event.target.value))}>
              {[3, 4, 5].map((limit) => <option key={limit} value={limit}>{limit} violations</option>)}
            </select>
          </label>
          <p className="text-xs leading-5 text-muted-foreground sm:col-span-2">
            The timer starts on the student's first consent and remains tied to the server start time after refresh. Supported browser checks record tab/full-screen changes and camera loss; face counting is not enabled.
          </p>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">Choose from the question library</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Active multiple-choice, essay, and coding questions are shown. Multiple-choice options are included,
              but correct answers and grading data are never copied.
            </p>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              value={questionSearch}
              onChange={(event) => setQuestionSearch(event.target.value)}
              placeholder="Search question text…"
            />
          </div>
          {questionQuery.isPending ? (
            <p role="status" className="py-4 text-sm text-muted-foreground">Loading available questions…</p>
          ) : questionQuery.isError ? (
            <div role="alert" className="rounded-lg border p-3 text-sm">
              <p>Could not load the question library: {describeApiError(questionQuery.error).message}</p>
              <Button className="mt-2" size="sm" variant="outline" onClick={() => void questionQuery.refetch()}>Retry</Button>
            </div>
          ) : (questionQuery.data ?? []).length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
              No eligible questions found. You can still add a custom question below.
            </p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-auto rounded-xl border p-2">
              {(questionQuery.data ?? []).map((question) => {
                const alreadySelected = selectedIds.has(question.id);
                return (
                  <article key={question.id} className="flex flex-col gap-2 rounded-xl border border-transparent p-3 transition-all duration-150 hover:border-slate-200 hover:bg-slate-50/70 dark:hover:border-slate-700 dark:hover:bg-slate-900/60 sm:flex-row sm:items-start sm:justify-between motion-reduce:transition-none">
                    <div className="min-w-0">
                      <p className="whitespace-pre-wrap text-sm">{question.content}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="border-slate-300 dark:border-slate-700">{questionTypeLabel(question.type)}</Badge>
                        <p className="text-xs text-muted-foreground">{question.topic || "No topic"} · {question.difficulty}</p>
                      </div>
                      {question.type === "MULTIPLE_CHOICE" && question.options.length > 0 && (
                        <ol className="mt-2 list-inside list-decimal space-y-1 rounded-lg bg-slate-50 p-2 text-xs text-muted-foreground dark:bg-slate-900">
                          {question.options.map((option, index) => <li key={`${question.id}-option-${index}`}>{option}</li>)}
                        </ol>
                      )}
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="transition-all duration-150 hover:-translate-y-0.5 motion-reduce:transition-none"
                      disabled={alreadySelected || selectedQuestions.length >= 50}
                      onClick={() => addBankQuestion(question)}
                    >
                      <Plus className="mr-1.5 size-4" />{alreadySelected ? "Added" : "Add"}
                    </Button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="font-semibold">Add a custom question</h2>
            <p className="mt-1 text-sm text-muted-foreground">One question at a time; no special separators or format to memorize.</p>
          </div>
          <Textarea
            value={customQuestion}
            maxLength={2000}
            rows={3}
            onChange={(event) => setCustomQuestion(event.target.value)}
            placeholder="Write an open-ended question…"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">{customQuestion.length}/2,000 characters</span>
            <Button type="button" variant="outline" onClick={addCustomQuestion} disabled={selectedQuestions.length >= 50}>
              <Plus className="mr-2 size-4" />Add custom question
            </Button>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">Questions in this invitation</h2>
              <p className="text-sm text-muted-foreground">Question order determines the order shown to the student.</p>
            </div>
            <span className="rounded-full border px-3 py-1 text-sm font-medium">{selectedQuestions.length} / 50</span>
          </div>
          {selectedQuestions.length === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">Add at least one question to continue.</p>
          ) : (
            <ol className="space-y-2">
              {selectedQuestions.map((question, index) => (
                <li key={question.key} className="flex items-start gap-3 rounded-xl border p-3 transition-all duration-150 hover:border-slate-400 dark:hover:border-slate-600 motion-reduce:transition-none">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border text-sm font-semibold">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="whitespace-pre-wrap text-sm">{question.prompt}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{question.sourceLabel}</p>
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="transition-transform duration-150 hover:scale-105 motion-reduce:transition-none"
                    aria-label={`Remove question ${index + 1}`}
                    onClick={() => setSelectedQuestions((current) => current.filter((item) => item.key !== question.key))}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ol>
          )}
        </section>
        </div>}

        {step === 2 && <div key="step-2" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none">
        <section className="space-y-3 border-t pt-5">
          <h2 className="font-semibold">Recipients</h2>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Delivery channel">
            <Button type="button" variant={channel === "system" ? "default" : "outline"} onClick={() => setChannel("system")}>
              <Users className="mr-2 size-4" />System students
            </Button>
            <Button type="button" variant={channel === "email" ? "default" : "outline"} onClick={() => setChannel("email")}>
              <Mail className="mr-2 size-4" />External email
            </Button>
          </div>
          {channel === "system" ? (
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  className="pl-9"
                  value={recipientSearch}
                  onChange={(event) => {
                    setRecipientSearch(event.target.value);
                    setRecipientPage(0);
                  }}
                  placeholder="Search students by name, email, or student code…"
                  aria-label="Search students"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p className="text-muted-foreground">
                  {recipientsQuery.data?.totalElements ?? 0} matching student(s) · {selectedUsers.length}/{MAX_RECIPIENTS_PER_INVITATION} selected
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={recipientsQuery.isPending || visibleStudents.length === 0}
                  onClick={toggleVisibleStudents}
                >
                  {visiblePageSelected ? "Deselect this page" : `Select this page (${visibleStudents.length})`}
                </Button>
              </div>
              <div className="max-h-72 space-y-1 overflow-auto rounded-xl border p-2" aria-label="Student search results">
                {recipientsQuery.isPending ? (
                  <p role="status" className="p-3 text-sm text-muted-foreground">Searching students…</p>
                ) : recipientsQuery.isError ? (
                  <div role="alert" className="p-3 text-sm">
                    <p>Could not load students. {describeApiError(recipientsQuery.error).message}</p>
                    <Button className="mt-2" size="sm" variant="outline" onClick={() => void recipientsQuery.refetch()}>Retry</Button>
                  </div>
                ) : visibleStudents.length === 0 ? (
                  <p className="p-3 text-sm text-muted-foreground">
                    {deferredRecipientSearch ? "No students match this search." : "No active student accounts are available."}
                  </p>
                ) : visibleStudents.map((user) => {
                  const checked = selectedStudentIds.has(user.id);
                  const atLimit = selectedUsers.length >= MAX_RECIPIENTS_PER_INVITATION;
                  return (
                    <label key={user.id} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-slate-100 focus-within:ring-2 focus-within:ring-ring dark:hover:bg-slate-800 motion-reduce:transition-none">
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!checked && atLimit}
                        onChange={(event) => setSelectedUsers((current) => event.target.checked
                          ? current.length < MAX_RECIPIENTS_PER_INVITATION ? [...current, user] : current
                          : current.filter((item) => item.id !== user.id))}
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{user.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              {(recipientsQuery.data?.totalPages ?? 0) > 1 && (
                <div className="flex items-center justify-between gap-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={recipientPage === 0 || recipientsQuery.isFetching}
                    onClick={() => setRecipientPage((page) => Math.max(0, page - 1))}
                  >
                    Previous
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {recipientPage + 1} of {recipientsQuery.data?.totalPages}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={recipientPage + 1 >= (recipientsQuery.data?.totalPages ?? 0) || recipientsQuery.isFetching}
                    onClick={() => setRecipientPage((page) => page + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
              {selectedUsers.length > 0 && (
                <div className="space-y-2 rounded-xl border bg-slate-50/80 p-3 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold" aria-live="polite">Selected students ({selectedUsers.length}/{MAX_RECIPIENTS_PER_INVITATION})</p>
                    <Button type="button" size="sm" variant="ghost" className="h-7" onClick={() => setSelectedUsers([])}>Clear selection</Button>
                  </div>
                  <ul className="flex flex-wrap gap-2">
                    {selectedUsers.map((user) => (
                      <li key={user.id} className="flex max-w-full items-center gap-1 rounded-full border bg-background py-1 pl-3 pr-1 text-xs">
                        <span className="max-w-52 truncate">{user.name}</span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="size-6 shrink-0 rounded-full transition-transform duration-150 hover:scale-105 motion-reduce:transition-none"
                          aria-label={`Remove ${user.name}`}
                          onClick={() => setSelectedUsers((current) => current.filter((item) => item.id !== user.id))}
                        >
                          <X className="size-3" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <label className="grid gap-1.5 text-sm font-medium">
              Email addresses
              <Textarea
                className="font-normal"
                rows={4}
                value={emailInput}
                onChange={(event) => setEmailInput(event.target.value)}
                placeholder="One address per line; commas and semicolons also work"
              />
              <span className="text-xs font-normal text-muted-foreground">
                Up to 100 recipients per batch. Each address receives a private interview link.
              </span>
              {(hasInvalidEmail || addresses.length > 100) && <span role="alert" className="text-xs font-normal text-destructive">
                {addresses.length > 100 ? "A batch can contain at most 100 email addresses." : "Check the email address format."}
              </span>}
            </label>
          )}
        </section>

        <section className="space-y-3 border-t pt-5">
          <div>
            <h2 className="font-semibold">Primary reviewer <span className="font-normal text-muted-foreground">(optional)</span></h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Assign one active user with interview review permission. If left blank, you remain the primary reviewer.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <label className="grid gap-1.5 text-sm font-medium">
              Search reviewers
              <Input
                value={reviewerSearch}
                onChange={(event) => {
                  setReviewerSearch(event.target.value);
                  setReviewerPage(0);
                }}
                placeholder="Name or email"
              />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Select reviewer
              <select
                className="h-10 rounded-md border bg-background px-3 text-sm font-normal"
                value={selectedReviewer?.id ?? ""}
                onChange={(event) => {
                  const reviewerId = Number(event.target.value);
                  const reviewer = reviewersQuery.data?.content.find((user) => user.id === reviewerId);
                  setSelectedReviewer(reviewer ?? null);
                }}
              >
                <option value="">Invitation creator (default)</option>
                {selectedReviewer
                  && !reviewersQuery.data?.content.some((reviewer) => reviewer.id === selectedReviewer.id)
                  && <option value={selectedReviewer.id}>{selectedReviewer.name} · {selectedReviewer.email}</option>}
                {(reviewersQuery.data?.content ?? []).map((reviewer) => (
                  <option key={reviewer.id} value={reviewer.id}>{reviewer.name} · {reviewer.email}</option>
                ))}
              </select>
            </label>
          </div>
          {reviewersQuery.isPending ? (
            <p role="status" className="text-sm text-muted-foreground">Loading eligible reviewers…</p>
          ) : reviewersQuery.isError ? (
            <div role="alert" className="rounded-lg border p-3 text-sm">
              <p>Could not load reviewers. {describeApiError(reviewersQuery.error).message}</p>
              <Button className="mt-2" size="sm" variant="outline" onClick={() => void reviewersQuery.refetch()}>Retry</Button>
            </div>
          ) : (reviewersQuery.data?.totalPages ?? 0) > 1 ? (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                {reviewersQuery.data?.totalElements} eligible reviewer(s)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={reviewerPage === 0 || reviewersQuery.isFetching}
                  onClick={() => setReviewerPage((page) => Math.max(0, page - 1))}
                >
                  Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  Page {reviewerPage + 1} of {reviewersQuery.data?.totalPages}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={reviewerPage + 1 >= (reviewersQuery.data?.totalPages ?? 0) || reviewersQuery.isFetching}
                  onClick={() => setReviewerPage((page) => page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
          {!reviewersQuery.isPending && !reviewersQuery.isError
            && reviewersQuery.data?.totalElements === 0 && (
            <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
              No eligible reviewers match this search. The invitation creator will remain the reviewer.
            </p>
          )}
          {selectedReviewer && <p className="rounded-lg border bg-muted/30 p-3 text-sm">
            Assigned reviewer: <span className="font-medium">{selectedReviewer.name}</span> · {selectedReviewer.email}
          </p>}
        </section>
        </div>}

        {step === 3 && <section key="step-3" className="space-y-4 rounded-2xl border bg-slate-50/60 p-4 animate-in fade-in slide-in-from-bottom-2 duration-300 dark:bg-slate-900/30 motion-reduce:animate-none sm:p-5">
          <div>
            <h2 className="font-semibold">Review before sending</h2>
            <p className="mt-1 text-sm text-muted-foreground">Check the invitation details and recipients before creating individual links.</p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Interview title</dt><dd className="mt-1 font-medium">{title.trim()}</dd></div>
            <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Questions</dt><dd className="mt-1 font-medium">{selectedQuestions.length}</dd></div>
            <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Opens / expires</dt><dd className="mt-1 font-medium">{new Date(startsAt).toLocaleString()} / {new Date(expiresAt).toLocaleString()}</dd></div>
            <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Duration / violation limit</dt><dd className="mt-1 font-medium">{durationMinutes} minutes / {violationLimit}</dd></div>
            <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Recipients</dt><dd className="mt-1 font-medium">{channel === "system" ? `${selectedUsers.length} students` : `${addresses.length} email address(es)`}</dd></div>
            <div className="rounded-xl border bg-background p-3"><dt className="text-xs text-muted-foreground">Primary reviewer</dt><dd className="mt-1 font-medium">{selectedReviewer?.name ?? "Invitation creator"}</dd></div>
          </dl>
          <div className="space-y-2">
            <h3 className="text-sm font-medium">Question order</h3>
            <ol className="space-y-2">
              {selectedQuestions.slice(0, 5).map((question, index) => (
                <li key={question.key} className="flex gap-2 rounded-lg border p-3 text-sm">
                  <span className="font-medium tabular-nums">{index + 1}.</span>
                  <span className="line-clamp-2">{question.prompt}</span>
                </li>
              ))}
            </ol>
            {selectedQuestions.length > 5 && <p className="text-xs text-muted-foreground">And {selectedQuestions.length - 5} more question(s).</p>}
          </div>
          {channel === "system" ? (
            <p className="text-sm text-muted-foreground">{selectedUsers.length} individual in-app invitation(s) will be created.</p>
          ) : (
            <div className="rounded-lg border p-3 text-sm">
              <p className="font-medium">{addresses.length} external email invitation(s)</p>
              <p className="mt-1 break-all text-muted-foreground">{addresses.join(", ")}</p>
            </div>
          )}
          <p className="text-sm text-muted-foreground">
            Recording consent is required from each student. AI processing is optional and requires separate consent.
          </p>
        </section>}

        {validationMessage && <div role="alert" className="flex items-start gap-2 rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-900 animate-in fade-in slide-in-from-top-1 duration-200 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 motion-reduce:animate-none">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <p>{validationMessage}</p>
        </div>}
        <div className="sticky bottom-0 -mx-6 flex flex-wrap items-center justify-between gap-3 border-t bg-background/95 px-6 py-4 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <Button
            type="button"
            variant="outline"
            className="transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 motion-reduce:transition-none"
            disabled={step === 1 || sendMutation.isPending}
            onClick={() => { setValidationMessage(""); setStep((current) => current === 3 ? 2 : 1); }}
          >
            Back
          </Button>
          {step < 3 ? (
            <Button type="button" className="transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 motion-reduce:transition-none" onClick={continueToNextStep}>
              Continue to {step === 1 ? "recipients" : "review"}
            </Button>
          ) : (
            <Button
              className="transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 motion-reduce:transition-none"
              disabled={sendMutation.isPending}
              onClick={() => {
                setValidationMessage("");
                sendMutation.mutate();
              }}
            >
              {sendMutation.isPending ? "Sending invitations…" : "Confirm and send invitations"}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
