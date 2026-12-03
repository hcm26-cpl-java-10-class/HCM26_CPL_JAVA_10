import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { fakeHttp } from "@/test/fake-http";
import { renderAt } from "@/test/render";
import RecordedInterviewResponsePage from "./RecordedInterviewResponsePage";

vi.mock("@/api/axios", () => import("@/test/mocks").then((m) => m.axiosModule()));

const invitation = {
  recipientName: "Student One",
  interviewTypeName: "Java practice",
  questions: ["Explain dependency injection."],
  status: "INVITED",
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

it("keeps required recording consent separate from optional AI consent", async () => {
  const user = userEvent.setup();
  renderAt(<RecordedInterviewResponsePage />, {
    route: "/mock-interviews/record/test-token",
    path: "/mock-interviews/record/:token",
  });

  const recordingConsent = await screen.findByRole("checkbox", { name: /Required: recording consent/ });
  const aiConsent = screen.getByRole("checkbox", { name: /Optional: AI transcription preview/ });
  const startButton = screen.getByRole("button", { name: /Enable camera and start/ });

  expect(screen.getByText(/browser's speech-recognition service may process audio/)).toBeInTheDocument();
  expect(startButton).toBeDisabled();
  await user.click(aiConsent);
  expect(startButton).toBeDisabled();
  await user.click(recordingConsent);
  expect(startButton).toBeEnabled();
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
