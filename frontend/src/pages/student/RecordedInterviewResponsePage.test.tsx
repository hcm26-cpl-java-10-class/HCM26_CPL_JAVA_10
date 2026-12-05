import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { fakeHttp } from "@/test/fake-http";
import { renderAt } from "@/test/render";
import RecordedInterviewResponsePage from "./RecordedInterviewResponsePage";

vi.mock("@/api/axios", () => import("@/test/mocks").then((m) => m.axiosModule()));
const originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");

const invitation = {
  recipientName: "Student One",
  interviewTypeName: "Java practice",
  questions: ["Explain dependency injection."],
  status: "INVITED",
  startsAt: null,
  invitationExpiresAt: "2030-01-01T00:00:00Z",
  durationMinutes: 45,
  violationLimit: 5,
  questionScoringEnabled: true,
  interviewStartedAt: null,
  interviewDeadlineAt: null,
  uploadedChunks: 0,
  focusViolationCount: 0,
  violationEvents: [],
  answers: [],
  questionScores: [],
  failureReason: null,
  videoAvailable: false,
  aiProcessingConsentGiven: false,
  feedbackPublishedAt: null,
  overallFeedback: null,
  recommendation: null,
  scores: [],
};

beforeEach(() => {
  fakeHttp.reset();
  fakeHttp.on("get", "/public/interviews/recorded/test-token", invitation);
});

afterEach(() => {
  if (originalMediaDevices) Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
  else Reflect.deleteProperty(navigator, "mediaDevices");
});

it("keeps required recording consent separate from optional AI consent", async () => {
  const user = userEvent.setup();
  renderAt(<RecordedInterviewResponsePage />, {
    route: "/mock-interviews/record/test-token",
    path: "/mock-interviews/record/:token",
  });

  const recordingConsent = await screen.findByRole("checkbox", { name: /Required: recording consent/ });
  const aiConsent = screen.getByRole("checkbox", { name: /Optional: speech-to-text and AI review suggestions/ });
  const startButton = screen.getByRole("button", { name: /Agree and start interview/ });

  expect(screen.getByText(/browser speech service processes your spoken answers into text/)).toBeInTheDocument();
  expect(screen.queryByText("Explain dependency injection.")).not.toBeInTheDocument();
  expect(startButton).toBeDisabled();
  await user.click(aiConsent);
  expect(startButton).toBeDisabled();
  await user.click(recordingConsent);
  expect(startButton).toBeEnabled();
});

it("starts camera permission from the consent action without opening an extra confirmation dialog", async () => {
  const getUserMedia = vi.fn().mockRejectedValue(new Error("Camera permission denied"));
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  const user = userEvent.setup();
  renderAt(<RecordedInterviewResponsePage />, {
    route: "/mock-interviews/record/test-token",
    path: "/mock-interviews/record/:token",
  });

  await user.click(await screen.findByRole("checkbox", { name: /Required: recording consent/ }));
  await user.click(screen.getByRole("button", { name: /Agree and start interview/ }));

  expect(getUserMedia).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("sends the separate AI-consent choice to the consent endpoint", async () => {
  const url = "/public/interviews/recorded/test-token/consent";
  fakeHttp.on("post", url, (request: { data?: unknown }) => request.data);

  await mockInterviewApi.consentToRecordedInterview("test-token");
  await mockInterviewApi.consentToRecordedInterview("test-token", true);

  expect(fakeHttp.callsTo("post", url).map((call) => call.data)).toEqual([
    { recordingConsent: true, aiProcessingConsent: false },
    { recordingConsent: true, aiProcessingConsent: true },
  ]);
});
