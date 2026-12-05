import { useCallback, useEffect, useRef, useState } from "react";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike extends ArrayLike<SpeechRecognitionAlternativeLike> {
  isFinal: boolean;
}

interface SpeechRecognitionResultEventLike extends Event {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

export type LiveSpeechRecognitionStatus =
  | "idle"
  | "listening"
  | "paused"
  | "unsupported"
  | "error";

function joinTranscript(...parts: string[]) {
  return parts.map((part) => part.trim()).filter(Boolean).join(" ");
}

export function useLiveSpeechRecognition(enabled: boolean, language?: string) {
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [status, setStatus] = useState<LiveSpeechRecognitionStatus>("idle");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldRunRef = useRef(false);
  const pauseRequestedRef = useRef(false);
  const recognitionFailedRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const restartAttemptsRef = useRef(0);
  const completedTranscriptRef = useRef("");
  const currentSessionTranscriptRef = useRef("");
  const startRef = useRef<() => void>(() => undefined);

  const start = useCallback(() => {
    if (!enabled) return;
    if (!shouldRunRef.current) restartAttemptsRef.current = 0;
    shouldRunRef.current = true;
    pauseRequestedRef.current = false;
    if (recognitionRef.current) {
      setStatus("listening");
      return;
    }

    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      shouldRunRef.current = false;
      setStatus("unsupported");
      return;
    }

    recognitionFailedRef.current = false;
    currentSessionTranscriptRef.current = "";
    const recognition = new Recognition();
    recognition.lang = language || navigator.language || "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      if (recognitionRef.current !== recognition) return;
      const finalParts: string[] = [];
      const interimParts: string[] = [];
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result?.[0]?.transcript.trim();
        if (!text) continue;
        (result.isFinal ? finalParts : interimParts).push(text);
      }
      currentSessionTranscriptRef.current = finalParts.join(" ");
      if (finalParts.length > 0) restartAttemptsRef.current = 0;
      setTranscript(joinTranscript(completedTranscriptRef.current, currentSessionTranscriptRef.current));
      setInterimTranscript(interimParts.join(" "));
    };

    recognition.onerror = (event) => {
      if (recognitionRef.current !== recognition || event.error === "no-speech" || event.error === "aborted") {
        return;
      }
      if (event.error === "network" && shouldRunRef.current && restartAttemptsRef.current < 5) {
        restartAttemptsRef.current += 1;
        recognitionFailedRef.current = false;
        setStatus("error");
        return;
      }
      recognitionFailedRef.current = true;
      shouldRunRef.current = false;
      setInterimTranscript("");
      setStatus("error");
    };

    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      recognitionRef.current = null;
      completedTranscriptRef.current = joinTranscript(
        completedTranscriptRef.current,
        currentSessionTranscriptRef.current,
      );
      currentSessionTranscriptRef.current = "";
      setTranscript(completedTranscriptRef.current);
      setInterimTranscript("");

      if (shouldRunRef.current) {
        setStatus(restartAttemptsRef.current > 0 ? "error" : "listening");
        const delay = Math.min(5000, 300 * (2 ** restartAttemptsRef.current));
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (shouldRunRef.current) startRef.current();
        }, delay);
      } else if (pauseRequestedRef.current) {
        setStatus("paused");
      } else if (recognitionFailedRef.current) {
        setStatus("error");
      } else {
        setStatus("idle");
      }
    };

    try {
      recognition.start();
      setStatus("listening");
    } catch {
      recognitionRef.current = null;
      shouldRunRef.current = false;
      recognitionFailedRef.current = true;
      setStatus("error");
    }
  }, [enabled, language]);

  useEffect(() => {
    startRef.current = start;
  }, [start]);

  const pause = useCallback(() => {
    shouldRunRef.current = false;
    pauseRequestedRef.current = true;
    if (restartTimerRef.current != null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const recognition = recognitionRef.current;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        setStatus("paused");
      }
    } else {
      setStatus("paused");
    }
  }, []);

  const resume = useCallback(() => {
    if (!enabled) return;
    start();
  }, [enabled, start]);

  const stop = useCallback(() => {
    shouldRunRef.current = false;
    pauseRequestedRef.current = false;
    if (restartTimerRef.current != null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    const recognition = recognitionRef.current;
    if (recognition) {
      completedTranscriptRef.current = joinTranscript(
        completedTranscriptRef.current,
        currentSessionTranscriptRef.current,
      );
      currentSessionTranscriptRef.current = "";
      recognitionRef.current = null;
      try {
        recognition.abort();
      } catch {
        setStatus("error");
        return;
      }
    }
    setTranscript(completedTranscriptRef.current);
    setInterimTranscript("");
    setStatus("idle");
  }, []);

  const reset = useCallback(() => {
    stop();
    completedTranscriptRef.current = "";
    currentSessionTranscriptRef.current = "";
    setTranscript("");
    setInterimTranscript("");
    setStatus("idle");
  }, [stop]);

  useEffect(() => () => {
    shouldRunRef.current = false;
    if (restartTimerRef.current != null) window.clearTimeout(restartTimerRef.current);
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    recognition?.abort();
  }, []);

  return {
    transcript,
    interimTranscript,
    status,
    language: language || (typeof navigator === "undefined" ? "en-US" : navigator.language || "en-US"),
    start,
    pause,
    resume,
    stop,
    reset,
  };
}
