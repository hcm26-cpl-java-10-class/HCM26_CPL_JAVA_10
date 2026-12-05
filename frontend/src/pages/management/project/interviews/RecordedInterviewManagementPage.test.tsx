import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { httpError, networkError } from "@/test/fake-http";
import { renderAt } from "@/test/render";
import RecordedInterviewManagementPage from "./RecordedInterviewManagementPage";

vi.mock("@/components/layout/MainLayout", () => ({
  MainLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ hasPermission: () => true, activeRole: "ADMIN" }),
}));
vi.mock("@/api/features/mock-interviews.api", () => ({
  mockInterviewApi: {
    getRecordedInterviewInvitations: vi.fn(),
    getRecordedInterviewScorecard: vi.fn(),
    getRecordedInterviewVideo: vi.fn(),
    getRecordedInterviewAnalysis: vi.fn(),
    saveRecordedInterviewScorecard: vi.fn(),
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps answers, scoring and optional AI suggestions together while the reviewer decides the score", async () => {
  vi.mocked(mockInterviewApi.getRecordedInterviewInvitations).mockResolvedValue([{
    id: 12, recipientName: "Student", recipientEmail: "student@example.com",
    interviewTypeName: "Practice", questions: ["Explain Java", "Explain SQL"], status: "SUBMITTED",
    createdAt: "2026-01-01T00:00:00Z", startsAt: null, invitationExpiresAt: "2030-01-01T00:00:00Z",
    durationMinutes: 45, violationLimit: 5, questionScoringEnabled: true,
    interviewStartedAt: null, submittedAt: "2026-01-01T00:00:00Z", scorecardSubmittedAt: null,
    videoExpiresAt: "2030-01-01T00:00:00Z", videoAvailable: true, transcriptAvailable: true,
    focusViolationCount: 0, failureReason: null, violationEvents: [],
    answers: [{ questionNumber: 1, answer: "Java answer", submitted: true, updatedAt: "2026-01-01T00:00:00Z" }],
    scorecardSubmitted: false, feedbackPublished: false, archived: false, emailStatus: null,
    reviewAllowed: true, assignedReviewerName: null, aiAnalysisStatus: "COMPLETED",
    aiAnalysisAttempts: 1, aiAnalysisError: null,
  }]);
  const scorecard = {
    invitationId: 12, version: 3, privateNotes: null, overallFeedback: null,
    recommendation: null, submittedAt: null, publishedAt: null, overallPercent: null,
    scores: [
      { competencyName: "Question 1", competencyDescription: "Explain Java", score: null, weight: 1, maxScore: 5, feedback: null },
      { competencyName: "Question 2", competencyDescription: "Explain SQL", score: null, weight: 1, maxScore: 5, feedback: null },
    ],
    questionScores: [
      { questionNumber: 2, score: null, feedback: null },
      { questionNumber: 1, score: null, feedback: null },
    ],
  };
  vi.mocked(mockInterviewApi.getRecordedInterviewScorecard).mockResolvedValue(scorecard);
  vi.mocked(mockInterviewApi.saveRecordedInterviewScorecard).mockResolvedValue(scorecard);
  vi.mocked(mockInterviewApi.getRecordedInterviewAnalysis).mockResolvedValue({
    transcripts: [],
    proposals: [{ questionNumber: 1, competencyName: "Question 1", score: 4, maxScore: 5, feedback: "AI feedback", confidence: "HIGH" }],
    overallFeedbackSuggestion: "", recommendationSuggestion: "", model: "test",
    analyzedAt: "2026-01-01T00:00:00Z", focusViolationCount: 0,
  });
  const user = userEvent.setup();
  renderAt(<RecordedInterviewManagementPage />, {
    route: "/mock-interviews/recordings/12",
    path: "/mock-interviews/recordings/:invitationId",
  });

  const question = await screen.findByRole("article", { name: "Question 1 review" });
  expect(within(question).getAllByText("Explain Java")).toHaveLength(2);
  expect(within(question).getByText("Java answer")).toBeInTheDocument();
  const secondQuestion = screen.getByRole("article", { name: "Question 2 review" });
  expect(within(secondQuestion).queryByRole("spinbutton")).not.toBeInTheDocument();
  const score = within(question).getByRole("spinbutton", { name: "Question 1 score" });
  expect(score).toHaveValue(null);
  await user.click(await within(question).findByRole("button", { name: "Apply AI suggestion" }));
  expect(score).toHaveValue(4);
  await user.clear(score);
  await user.type(score, "3");
  await user.clear(within(question).getByRole("textbox", { name: "Question 1 feedback" }));
  await user.type(within(question).getByRole("textbox", { name: "Question 1 feedback" }), "Reviewer feedback");
  await user.click(within(secondQuestion).getByRole("button", { name: /Question 2/ }));
  expect(within(question).queryByRole("spinbutton")).not.toBeInTheDocument();
  expect(within(secondQuestion).getByRole("spinbutton", { name: "Question 2 score" })).toBeInTheDocument();
  await user.click(within(question).getByRole("button", { name: /Question 1/ }));
  expect(within(question).getByRole("spinbutton", { name: "Question 1 score" })).toHaveValue(3);
  expect(within(question).getByRole("textbox", { name: "Question 1 feedback" })).toHaveValue("Reviewer feedback");
  await user.click(screen.getByRole("button", { name: "Save draft" }));

  await waitFor(() => expect(mockInterviewApi.saveRecordedInterviewScorecard).toHaveBeenCalled());
  expect(vi.mocked(mockInterviewApi.saveRecordedInterviewScorecard).mock.calls.at(-1)?.[1]).toMatchObject({
    submit: false,
    scores: [{ competencyName: "Question 1", score: 3, feedback: "Reviewer feedback" }, { competencyName: "Question 2", score: null }],
    questionScores: [{ questionNumber: 2, score: null }, { questionNumber: 1, score: 3, feedback: "Reviewer feedback" }],
  });
});

it("preserves competency-based scoring and keeps completed reviews locked", async () => {
  vi.mocked(mockInterviewApi.getRecordedInterviewInvitations).mockResolvedValue([{
    id: 12, recipientName: "Student", recipientEmail: "student@example.com",
    interviewTypeName: "Practice", questions: ["Explain Java"], status: "SUBMITTED",
    createdAt: "2026-01-01T00:00:00Z", startsAt: null, invitationExpiresAt: "2030-01-01T00:00:00Z",
    durationMinutes: 45, violationLimit: 5, questionScoringEnabled: false,
    interviewStartedAt: null, submittedAt: "2026-01-01T00:00:00Z", scorecardSubmittedAt: "2026-01-02T00:00:00Z",
    videoExpiresAt: "2030-01-01T00:00:00Z", videoAvailable: true, transcriptAvailable: false,
    focusViolationCount: 0, failureReason: null, violationEvents: [], answers: [],
    scorecardSubmitted: true, feedbackPublished: false, archived: false, emailStatus: null,
    reviewAllowed: true, assignedReviewerName: null, aiAnalysisStatus: "NOT_CONSENTED",
    aiAnalysisAttempts: 0, aiAnalysisError: null,
  }]);
  vi.mocked(mockInterviewApi.getRecordedInterviewScorecard).mockResolvedValue({
    invitationId: 12, version: 1, privateNotes: null, overallFeedback: null,
    recommendation: null, submittedAt: "2026-01-02T00:00:00Z", publishedAt: null, overallPercent: null,
    scores: [{ competencyName: "Communication", competencyDescription: "Clarity", score: 3, weight: 1, maxScore: 5, feedback: "Clear" }],
    questionScores: [],
  });
  renderAt(<RecordedInterviewManagementPage />, {
    route: "/mock-interviews/recordings/12",
    path: "/mock-interviews/recordings/:invitationId",
  });

  const question = await screen.findByRole("article", { name: "Question 1 review" });
  expect(within(question).getAllByText("Explain Java")).toHaveLength(2);
  expect(within(question).queryByRole("spinbutton")).not.toBeInTheDocument();
  expect(screen.getByRole("spinbutton", { name: "Communication score" })).toHaveValue(3);
  expect(screen.getByRole("spinbutton", { name: "Communication score" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Publish feedback to student" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reopen for revision" })).toBeInTheDocument();
});

it("reports a failed video request, retries it, and reports playback errors separately", async () => {
  vi.mocked(mockInterviewApi.getRecordedInterviewInvitations).mockResolvedValue([{
    id: 12, recipientName: "Student", recipientEmail: "student@example.com",
    interviewTypeName: "Practice", questions: [], status: "SUBMITTED",
    createdAt: "2026-01-01T00:00:00Z", startsAt: null, invitationExpiresAt: "2030-01-01T00:00:00Z",
    durationMinutes: 45, violationLimit: 5, questionScoringEnabled: false,
    interviewStartedAt: null, submittedAt: "2026-01-01T00:00:00Z", scorecardSubmittedAt: null,
    videoExpiresAt: "2030-01-01T00:00:00Z", videoAvailable: true, transcriptAvailable: false,
    focusViolationCount: 0, failureReason: null, violationEvents: [], answers: [],
    scorecardSubmitted: false, feedbackPublished: false, archived: false, emailStatus: null,
    reviewAllowed: true, assignedReviewerName: null, aiAnalysisStatus: "NOT_CONSENTED",
    aiAnalysisAttempts: 0, aiAnalysisError: null,
  }]);
  vi.mocked(mockInterviewApi.getRecordedInterviewScorecard).mockResolvedValue({
    invitationId: 12, version: 0, privateNotes: null, overallFeedback: null,
    recommendation: null, submittedAt: null, publishedAt: null,
    scores: [], questionScores: [], overallPercent: null,
  });
  let resolveVideo!: (blob: Blob) => void;
  const pendingVideo = new Promise<Blob>((resolve) => { resolveVideo = resolve; });
  vi.mocked(mockInterviewApi.getRecordedInterviewVideo)
    .mockRejectedValueOnce(networkError())
    .mockRejectedValueOnce(httpError(503))
    .mockReturnValueOnce(pendingVideo);
  vi.stubGlobal("URL", Object.assign(URL, {
    createObjectURL: vi.fn(() => "blob:recorded-video"),
    revokeObjectURL: vi.fn(),
  }));
  const user = userEvent.setup();
  const { container, unmount } = renderAt(<RecordedInterviewManagementPage />, {
    route: "/mock-interviews/recordings/12",
    path: "/mock-interviews/recordings/:invitationId",
  });

  await user.click(await screen.findByRole("button", { name: "Show student video" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Không thể nhận video");
  await user.click(screen.getByRole("button", { name: "Thử tải lại video" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("HTTP 503");
  await user.click(screen.getByRole("button", { name: "Thử tải lại video" }));
  expect(screen.getByText("Đang tải video…")).toBeInTheDocument();
  resolveVideo(new Blob(["video"], { type: "video/webm" }));

  expect(await screen.findByRole("link", { name: /Open video in new tab/ })).toHaveAttribute("href", "blob:recorded-video");
  expect(screen.queryByText(/HTTP 503/)).not.toBeInTheDocument();
  const video = container.querySelector("video");
  expect(video).not.toBeNull();
  fireEvent.error(video!);
  expect(screen.getByRole("alert")).toHaveTextContent("Trình duyệt không thể phát video");
  await user.click(screen.getByRole("button", { name: "Hide student video" }));
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Show student video" }));
  expect(screen.getByRole("link", { name: /Open video in new tab/ })).toHaveAttribute("href", "blob:recorded-video");
  expect(mockInterviewApi.getRecordedInterviewVideo).toHaveBeenCalledTimes(3);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:recorded-video");
});
