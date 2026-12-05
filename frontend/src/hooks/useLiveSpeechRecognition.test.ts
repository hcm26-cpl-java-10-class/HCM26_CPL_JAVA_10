import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useLiveSpeechRecognition } from "./useLiveSpeechRecognition";

type TestSpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };
type TestSpeechEvent = Event & { results: ArrayLike<TestSpeechResult> };

class FakeSpeechRecognition {
  static instances: FakeSpeechRecognition[] = [];

  continuous = false;
  interimResults = false;
  lang = "";
  onresult: ((event: TestSpeechEvent) => void) | null = null;
  onerror: ((event: Event & { error: string }) => void) | null = null;
  onend: (() => void) | null = null;

  constructor() {
    FakeSpeechRecognition.instances.push(this);
  }

  start() {}

  stop() {
    this.onend?.();
  }

  abort() {
    this.onend?.();
  }

  emitResults(results: TestSpeechResult[]) {
    const event = new Event("result") as TestSpeechEvent;
    Object.defineProperty(event, "results", { value: results });
    this.onresult?.(event);
  }

  emitError(error: string) {
    const event = Object.assign(new Event("error"), { error });
    this.onerror?.(event);
  }
}

const originalSpeechRecognition = Object.getOwnPropertyDescriptor(window, "SpeechRecognition");
const originalWebkitSpeechRecognition = Object.getOwnPropertyDescriptor(window, "webkitSpeechRecognition");

afterEach(() => {
  vi.useRealTimers();
  FakeSpeechRecognition.instances = [];
  if (originalSpeechRecognition) {
    Object.defineProperty(window, "SpeechRecognition", originalSpeechRecognition);
  } else {
    Reflect.deleteProperty(window, "SpeechRecognition");
  }
  if (originalWebkitSpeechRecognition) {
    Object.defineProperty(window, "webkitSpeechRecognition", originalWebkitSpeechRecognition);
  } else {
    Reflect.deleteProperty(window, "webkitSpeechRecognition");
  }
});

it("shows final and interim speech and resumes after a recording pause", () => {
  Object.defineProperty(window, "SpeechRecognition", {
    configurable: true,
    value: FakeSpeechRecognition,
  });
  const { result } = renderHook(() => useLiveSpeechRecognition(true));

  act(() => result.current.start());
  const firstRecognition = FakeSpeechRecognition.instances[0];
  expect(firstRecognition?.continuous).toBe(true);
  expect(firstRecognition?.interimResults).toBe(true);

  act(() => firstRecognition?.emitResults([
    Object.assign([{ transcript: "I build APIs." }], { isFinal: true }),
    Object.assign([{ transcript: "with Spring" }], { isFinal: false }),
  ]));
  expect(result.current.transcript).toBe("I build APIs.");
  expect(result.current.interimTranscript).toBe("with Spring");

  act(() => result.current.pause());
  expect(result.current.status).toBe("paused");
  act(() => result.current.resume());
  expect(FakeSpeechRecognition.instances).toHaveLength(2);
  expect(result.current.status).toBe("listening");
});

it("reports when live speech recognition is unavailable", () => {
  Object.defineProperty(window, "SpeechRecognition", { configurable: true, value: undefined });
  Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value: undefined });
  const { result } = renderHook(() => useLiveSpeechRecognition(true));

  act(() => result.current.start());

  expect(result.current.status).toBe("unsupported");
});

it("retries transient speech network errors using the selected language", () => {
  vi.useFakeTimers();
  Object.defineProperty(window, "SpeechRecognition", {
    configurable: true,
    value: FakeSpeechRecognition,
  });
  const { result } = renderHook(() => useLiveSpeechRecognition(true, "vi-VN"));

  act(() => result.current.start());
  const firstRecognition = FakeSpeechRecognition.instances[0];
  expect(firstRecognition?.lang).toBe("vi-VN");

  act(() => {
    firstRecognition?.emitError("network");
    firstRecognition?.onend?.();
  });
  expect(result.current.status).toBe("error");

  act(() => vi.advanceTimersByTime(600));
  expect(FakeSpeechRecognition.instances).toHaveLength(2);
  expect(result.current.status).toBe("listening");
  vi.useRealTimers();
});
