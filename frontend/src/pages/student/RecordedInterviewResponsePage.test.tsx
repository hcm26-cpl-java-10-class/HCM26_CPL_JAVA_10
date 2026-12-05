import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mockInterviewApi } from "@/api/features/mock-interviews.api";
import { fakeHttp, httpError, networkError } from "@/test/fake-http";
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
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

it("keeps required recording consent separate from optional AI consent", async () => {
  const user = userEvent.setup();
  renderAt(<RecordedInterviewResponsePage />, {
    route: "/mock-interviews/record/test-token",
    path: "/mock-interviews/record/:token",
  });

  const recordingConsent = await screen.findByRole("checkbox", { name: /Required: recording consent/ });
  const aiConsent = screen.getByRole("checkbox", { name: /Optional: speech-to-text and AI review suggestions/ });
  const startButton = screen.getByRole("button", { name: "Bắt đầu phỏng vấn" });

  expect(screen.getByText(/browser speech service processes your spoken answers into text/)).toBeInTheDocument();
  expect(screen.queryByText("Explain dependency injection.")).not.toBeInTheDocument();
  expect(startButton).toBeDisabled();
  await user.click(aiConsent);
  expect(startButton).toBeDisabled();
  await user.click(recordingConsent);
  expect(startButton).toBeEnabled();
});

it("reports camera permission errors in the device check dialog", async () => {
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
  await user.click(screen.getByRole("button", { name: "Bắt đầu phỏng vấn" }));
  await user.click(screen.getByRole("button", { name: "Kiểm tra camera và micro" }));

  expect(getUserMedia).toHaveBeenCalledTimes(1);
  expect(await screen.findByText("Camera permission denied")).toBeInTheDocument();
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

async function prepareRecording(questions = ["Explain dependency injection.", "Second question"]) {
  const track = { enabled: true, readyState: "live", stop: vi.fn(), addEventListener: vi.fn() };
  const stream = {
    getTracks: () => [track],
    getVideoTracks: () => [track],
    getAudioTracks: () => [track],
  };
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
  });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.stubGlobal("AudioContext", class {
    createAnalyser() { return { fftSize: 1024, getByteTimeDomainData: vi.fn() }; }
    createMediaStreamSource() { return { connect: vi.fn() }; }
    close() { return Promise.resolve(); }
  });
  vi.stubGlobal("MediaRecorder", class {
    static isTypeSupported() { return true; }
    state = "inactive";
    onstop: (() => void) | null = null;
    start() { this.state = "recording"; }
    pause() { this.state = "paused"; }
    resume() { this.state = "recording"; }
    stop() { this.state = "inactive"; this.onstop?.(); }
  });
  let recognition: {
    onresult: ((event: { results: { isFinal: boolean; 0: { transcript: string } }[] }) => void) | null;
  } | undefined;
  vi.stubGlobal("SpeechRecognition", class {
    onresult: ((event: { results: { isFinal: boolean; 0: { transcript: string } }[] }) => void) | null = null;
    start() { recognition = { onresult: (event) => this.onresult?.(event) }; }
    abort() {}
  });
  vi.stubGlobal("indexedDB", {
    open: () => {
      const request: { result: unknown; onsuccess?: () => void } = {
        result: {
          close: vi.fn(),
          transaction: () => ({
            objectStore: () => ({
              index: () => ({
                getAll: () => {
                  const result: { result: unknown[]; onsuccess?: () => void } = { result: [] };
                  setTimeout(() => result.onsuccess?.(), 0);
                  return result;
                },
              }),
            }),
          }),
        },
      };
      setTimeout(() => request.onsuccess?.(), 0);
      return request;
    },
  });
  localStorage.setItem("recorded-interview-answers:test-token", JSON.stringify({ 1: "My answer" }));
  fakeHttp.on("post", "/public/interviews/recorded/test-token/consent", {
    ...invitation,
    questions,
    status: "RECORDING",
    interviewStartedAt: new Date().toISOString(),
    interviewDeadlineAt: new Date(Date.now() + 60_000).toISOString(),
  });
  const answerUrl = "/public/interviews/recorded/test-token/answers";
  const user = userEvent.setup();
  renderAt(<RecordedInterviewResponsePage />, {
    route: "/mock-interviews/record/test-token",
    path: "/mock-interviews/record/:token",
  });

  await user.click(await screen.findByRole("checkbox", { name: /Required: recording consent/ }));
  await user.click(screen.getByRole("checkbox", { name: /Optional: speech-to-text and AI review suggestions/ }));
  await user.click(screen.getByRole("button", { name: "Bắt đầu phỏng vấn" }));
  await user.click(screen.getByRole("button", { name: "Kiểm tra camera và micro" }));
  await user.click(await screen.findByRole("button", { name: "Tiếp tục" }));
  await user.click(screen.getByRole("button", { name: "Bắt đầu phỏng vấn" }));
  await screen.findByRole("button", { name: "Xác nhận nộp câu trả lời" });
  return {
    user,
    answerUrl,
    speak: (transcript: string) => {
      if (!recognition?.onresult) throw new Error("Speech recognition has not started");
      act(() => recognition?.onresult?.({ results: [{ isFinal: true, 0: { transcript } }] }));
    },
  };
}

it("advances only after a successful save, supports empty answers and editing earlier answers", async () => {
  const { user, answerUrl, speak } = await prepareRecording();
  expect(within(screen.getByRole("region", { name: "Interview progress and submission" })).getByRole("button", { name: "Submit interview" })).toBeEnabled();
  fakeHttp.on("put", answerUrl, () => { throw httpError(400, { message: "Cannot save answer" }); });
  await user.click(await screen.findByRole("button", { name: "Xác nhận nộp câu trả lời" }));

  expect(await screen.findByText("Cannot save answer")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Question 1" })).toHaveAttribute("aria-current", "step");
  expect(screen.queryByText(/Câu trả lời số 1 đã được xác nhận trên máy chủ/)).not.toBeInTheDocument();

  fakeHttp.on("put", answerUrl, {});
  await user.click(screen.getByRole("button", { name: "Xác nhận nộp câu trả lời" }));
  expect(await screen.findByText("Second question")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Question 1, answered" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Question 2" })).toHaveAttribute("aria-current", "step");
  await waitFor(() => expect(screen.queryByText("Cannot save answer")).not.toBeInTheDocument());
  expect(fakeHttp.callsTo("put", answerUrl).at(-1)?.data).toEqual({
    questionNumber: 1, answer: "My answer", submitted: true,
  });

  await user.click(screen.getByRole("button", { name: "Xác nhận nộp câu trả lời" }));
  await user.click(screen.getByRole("button", { name: "Nộp câu hỏi trống" }));
  expect(await screen.findByText(/Câu trả lời số 2 đã được xác nhận trên máy chủ/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Question 2, answered" })).toHaveAttribute("aria-current", "step");
  expect(fakeHttp.callsTo("put", answerUrl).at(-1)?.data).toEqual({
    questionNumber: 2, answer: "", submitted: true,
  });

  await user.click(screen.getByRole("button", { name: "Question 1, answered" }));
  expect(screen.getByText("My answer")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Record answer again" }));
  speak("Updated answer");
  await user.click(screen.getByRole("button", { name: "Stop recording answer" }));
  await user.click(screen.getByRole("button", { name: "Xác nhận nộp câu trả lời" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Question 2, answered" })).toHaveAttribute("aria-current", "step"));
  expect(fakeHttp.callsTo("put", answerUrl).at(-1)?.data).toEqual({
    questionNumber: 1, answer: "Updated answer", submitted: true,
  });
  await user.click(screen.getByRole("button", { name: "Xác nhận nộp câu trả lời" }));
  expect(await screen.findByRole("dialog", { name: "Chưa có câu trả lời" })).toBeInTheDocument();
});

it("does not interrupt a different question when a previous save finishes late", async () => {
  const { user, answerUrl, speak } = await prepareRecording([
    "Explain dependency injection.", "Second question", "Third question",
  ]);
  let resolveSave: (() => void) | undefined;
  fakeHttp.on("put", answerUrl, () => new Promise<void>((resolve) => { resolveSave = resolve; }));

  await user.click(screen.getByRole("button", { name: "Xác nhận nộp câu trả lời" }));
  expect(await screen.findByRole("button", { name: "Đang lưu câu trả lời…" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Submit interview" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Question 3" }));
  await user.click(screen.getByRole("button", { name: "Record spoken answer" }));
  speak("Answer in progress");
  await waitFor(() => expect(resolveSave).toBeDefined());
  await act(async () => { resolveSave?.(); });

  expect(screen.getByRole("button", { name: "Question 3" })).toHaveAttribute("aria-current", "step");
  expect(screen.getByRole("button", { name: "Stop recording answer" })).toBeInTheDocument();
  expect(screen.getByText("Answer in progress")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Question 1, answered" })).toBeInTheDocument();
});

it("shows the recorded violation count and the remaining number before termination", async () => {
  await prepareRecording();
  fakeHttp.on("post", "/public/interviews/recorded/test-token/violations", {
    violationCount: 2, shouldTerminate: false,
  });
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));

  expect(await screen.findByText("Số lần vi phạm: 2 / 5")).toBeInTheDocument();
  expect(screen.getByText(/Còn 3 lần vi phạm nữa/)).toBeInTheDocument();
});

it("does not claim a violation count was saved when the request fails", async () => {
  await prepareRecording();
  fakeHttp.on("post", "/public/interviews/recorded/test-token/violations", () => { throw networkError(); });
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));

  expect(await screen.findByText(/Chưa thể đồng bộ lần vi phạm này/)).toBeInTheDocument();
  expect(screen.queryByText(/Số lần vi phạm:/)).not.toBeInTheDocument();
});

it("allows retrying a failed submission after a terminating violation", async () => {
  const { user, answerUrl } = await prepareRecording();
  fakeHttp.on("put", answerUrl, {});
  fakeHttp.on("post", "/public/interviews/recorded/test-token/violations", {
    violationCount: 5, shouldTerminate: true,
  });
  const submitUrl = "/public/interviews/recorded/test-token/submit";
  fakeHttp.on("post", submitUrl, () => { throw networkError(); });
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));

  expect(await screen.findByText(/Chưa thể lưu toàn bộ kết quả/)).toBeInTheDocument();
  expect(screen.queryByText(/Phỏng vấn đã kết thúc và kết quả đã được lưu/)).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Tôi đã hiểu" }));
  expect(screen.queryByRole("button", { name: "Bắt đầu phỏng vấn" })).not.toBeInTheDocument();
  fakeHttp.on("post", submitUrl, { ...invitation, status: "SUBMITTED" });
  await user.click(await screen.findByRole("button", { name: "Retry submission" }));
  expect(await screen.findByText("Interview submitted")).toBeInTheDocument();
  expect(fakeHttp.callsTo("post", submitUrl).at(-1)?.data).toEqual({
    focusViolationCount: 5, terminatedForViolation: true,
  });
});
