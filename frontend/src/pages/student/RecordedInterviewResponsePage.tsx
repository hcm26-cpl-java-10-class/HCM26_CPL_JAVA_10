import {
  mockInterviewApi,
  type RecordedInterviewPublic,
} from "@/api/features/mock-interviews.api";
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
import { useLiveSpeechRecognition } from "@/hooks/useLiveSpeechRecognition";
import { describeApiError } from "@/utils/api-error.utils";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock3,
  ListChecks,
  LoaderCircle,
  Mic,
  Play,
  Send,
  Video,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

const RECORDING_DB = "recorded-interview-progress";
const RECORDING_STORE = "video-chunks";

interface StoredRecordingChunk {
  id: string;
  interviewKey: string;
  index: number;
  blob: Blob;
}

function openRecordingDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(RECORDING_DB, 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(RECORDING_STORE, { keyPath: "id" });
      store.createIndex("interviewKey", "interviewKey", { unique: false });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local recording storage."));
  });
}

async function saveLocalChunk(chunk: StoredRecordingChunk) {
  const db = await openRecordingDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(RECORDING_STORE, "readwrite");
    transaction.objectStore(RECORDING_STORE).put(chunk);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save a local video segment."));
  }).finally(() => db.close());
}

async function getLocalChunks(interviewKey: string) {
  const db = await openRecordingDb();
  return new Promise<StoredRecordingChunk[]>((resolve, reject) => {
    const request = db.transaction(RECORDING_STORE, "readonly")
      .objectStore(RECORDING_STORE).index("interviewKey").getAll(interviewKey);
    request.onsuccess = () => resolve((request.result as StoredRecordingChunk[]).sort((a, b) => a.index - b.index));
    request.onerror = () => reject(request.error ?? new Error("Could not load local video segments."));
  }).finally(() => db.close());
}

async function deleteLocalChunk(id: string) {
  const db = await openRecordingDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(RECORDING_STORE, "readwrite");
    transaction.objectStore(RECORDING_STORE).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not clear an uploaded video segment."));
  }).finally(() => db.close());
}

function answerStorageKey(key: string) {
  return `recorded-interview-answers:${key}`;
}

function readLocalAnswers(key: string) {
  try {
    const raw = localStorage.getItem(answerStorageKey(key));
    if (!raw) return { answers: {} as Record<number, string>, error: "" };
    const value: unknown = JSON.parse(raw);
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Saved answer data has an unexpected format.");
    }
    return { answers: value as Record<number, string>, error: "" };
  } catch {
    return { answers: {} as Record<number, string>, error: "Local answer recovery is unavailable; server-saved answers remain intact." };
  }
}

function formatRemaining(seconds: number | null) {
  if (seconds == null) return "--:--";
  return `${String(Math.floor(seconds / 3600)).padStart(2, "0")}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function interviewErrorMessage(error: unknown, fallback: string) {
  const described = describeApiError(error, fallback);
  const fieldMessages = Object.values(described.fieldErrors).flat();
  if (fieldMessages.length > 0) return fieldMessages.join(" ");
  return described.kind === "validation" && described.message === "Some of the entered values are not valid."
    ? fallback
    : described.message;
}

export default function RecordedInterviewResponsePage() {
  const { token = "", invitationId } = useParams();
  const internalId = invitationId ? Number(invitationId) : null;
  const interviewKey = String(internalId ?? token);
  const query = useQuery({
    queryKey: ["recorded-interview-response", token || internalId],
    queryFn: () => internalId != null
      ? mockInterviewApi.getMyRecordedInterview(internalId)
      : mockInterviewApi.getPublicRecordedInterview(token),
    enabled: internalId != null ? Number.isInteger(internalId) && internalId > 0 : token.length > 0,
    retry: false,
  });
  const [serverData, setServerData] = useState<RecordedInterviewPublic | null>(null);
  const [recordingConsent, setRecordingConsent] = useState(false);
  const [aiProcessingConsent, setAiProcessingConsent] = useState(false);
  const speechLanguage = typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("vi")
    ? "vi-VN"
    : "en-US";
  const [preflightStream, setPreflightStream] = useState<MediaStream | null>(null);
  const [showPreflightDialog, setShowPreflightDialog] = useState(false);
  const [deviceCheckPassed, setDeviceCheckPassed] = useState(false);
  const [preflightError, setPreflightError] = useState("");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [startingRecording, setStartingRecording] = useState(false);
  const [recording, setRecording] = useState(false);
  const [pausedForFocus, setPausedForFocus] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answerDrafts, setAnswerDrafts] = useState(() => readLocalAnswers(interviewKey).answers);
  const [localStorageError] = useState(() => readLocalAnswers(interviewKey).error);
  const [savedAnswerNumbers, setSavedAnswerNumbers] = useState<Set<number>>(() => new Set());
  const [savingAnswerNumbers, setSavingAnswerNumbers] = useState<Set<number>>(() => new Set());
  const [violationMessage, setViolationMessage] = useState("");
  const [violationStatus, setViolationStatus] = useState<{ count: number; recorded: boolean; error?: string } | null>(null);
  const [showViolationWarning, setShowViolationWarning] = useState(false);
  const [showIncompleteWarning, setShowIncompleteWarning] = useState(false);
  const [showEmptyAnswerWarning, setShowEmptyAnswerWarning] = useState(false);
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const [timerExpired, setTimerExpired] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [answerError, setAnswerError] = useState<{ questionNumber: number; message: string } | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [clockNow, setClockNow] = useState(Date.now());
  const [finalizing, setFinalizing] = useState(false);
  const liveSpeech = useLiveSpeechRecognition(aiProcessingConsent, speechLanguage);
  const pauseLiveSpeech = liveSpeech.pause;
  const stopLiveSpeech = liveSpeech.stop;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const preflightVideoRef = useRef<HTMLVideoElement | null>(null);
  const preflightStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioMonitorRef = useRef<number | null>(null);
  const uploadQueueRef = useRef<Promise<void>>(Promise.resolve());
  const answerSaveQueuesRef = useRef(new Map<number, Promise<void>>());
  const uploadErrorRef = useRef(false);
  const nextChunkRef = useRef(0);
  const serverChunkCountRef = useRef(0);
  const violationCountRef = useRef(0);
  const focusPauseRef = useRef(false);
  const finishAfterRecordingRef = useRef(false);
  const terminatedForViolationRef = useRef(false);
  const flushRecordingRef = useRef<() => Promise<void>>(async () => undefined);
  const data = serverData ?? query.data;
  const backPath = internalId != null ? "/mock-interviews" : "/";
  const backLabel = internalId != null ? "Back to my interviews" : "Back to home";
  const deadlineAt = data?.interviewDeadlineAt ? Date.parse(data.interviewDeadlineAt) : null;
  const secondsRemaining = deadlineAt == null ? null : Math.max(0, Math.ceil((deadlineAt - clockNow) / 1000));
  const completed = submitted || data?.status === "SUBMITTED";
  const questionCount = data?.questions.length ?? 0;
  const answerFor = (number: number) => answerDrafts[number]
    ?? data?.answers.find((answer) => answer.questionNumber === number)?.answer
    ?? "";
  const answeredNumbers = useMemo(() => new Set([
    ...(data?.answers ?? []).filter((answer) => answer.submitted).map((answer) => answer.questionNumber),
    ...savedAnswerNumbers,
  ]), [data?.answers, savedAnswerNumbers]);
  const currentQuestionNumber = questionIndex + 1;
  const currentTranscript = [liveSpeech.transcript, liveSpeech.interimTranscript].filter(Boolean).join(" ").trim();
  const visibleAnswer = answering && currentTranscript ? currentTranscript : answerFor(currentQuestionNumber);
  const startAllowed = !data?.startsAt || Date.parse(data.startsAt) <= clockNow;
  const invitationExpired = Boolean(data?.invitationExpiresAt && Date.parse(data.invitationExpiresAt) <= clockNow);

  const saveAnswer = useCallback(async (questionNumber: number, answer: string, isSubmitted: boolean) => {
    const save = async () => {
      const request = { questionNumber, answer, submitted: isSubmitted };
      if (internalId != null) {
        await mockInterviewApi.saveMyRecordedInterviewAnswer(internalId, request);
      } else {
        await mockInterviewApi.saveRecordedInterviewAnswer(token, request);
      }
      setAnswerError((current) => current?.questionNumber === questionNumber ? null : current);
      if (isSubmitted) setSavedAnswerNumbers((current) => new Set(current).add(questionNumber));
    };
    const previousSave = answerSaveQueuesRef.current.get(questionNumber) ?? Promise.resolve();
    const queuedSave = previousSave.catch(() => undefined).then(save);
    answerSaveQueuesRef.current.set(questionNumber, queuedSave);
    try {
      await queuedSave;
    } finally {
      if (answerSaveQueuesRef.current.get(questionNumber) === queuedSave) {
        answerSaveQueuesRef.current.delete(questionNumber);
      }
    }
  }, [internalId, token]);

  const flushRecording = useCallback(async () => {
    const chunks = await getLocalChunks(interviewKey);
    for (const chunk of chunks) {
      if (chunk.index < serverChunkCountRef.current) {
        await deleteLocalChunk(chunk.id);
        continue;
      }
      if (chunk.index !== serverChunkCountRef.current) break;
      let uploadError: unknown;
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          if (internalId != null) {
            await mockInterviewApi.uploadMyRecordedInterviewChunk(internalId, chunk.index, chunk.blob);
          } else {
            await mockInterviewApi.uploadRecordedInterviewChunk(token, chunk.index, chunk.blob);
          }
          uploadError = undefined;
          break;
        } catch (cause) {
          uploadError = cause;
          if (attempt < 3) await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
      if (uploadError) {
        uploadErrorRef.current = true;
        throw uploadError;
      }
      await deleteLocalChunk(chunk.id);
      serverChunkCountRef.current += 1;
    }
    uploadErrorRef.current = false;
  }, [internalId, interviewKey, token]);
  flushRecordingRef.current = flushRecording;

  const reportError = useCallback((message: string) => {
    setError(message);
    toast.error("Interview needs attention", { description: message });
  }, []);

  const reportApiError = useCallback((cause: unknown, fallback: string) => {
    reportError(interviewErrorMessage(cause, fallback));
  }, [reportError]);

  const finalizeSubmission = useCallback(async (stoppedForViolation: boolean) => {
    if (submitted) return;
    setUploading(true);
    setFinalizing(true);
    setError("");
    try {
      for (const [questionNumber, answer] of Object.entries(answerDrafts)) {
        if (answer.trim()) {
          await saveAnswer(Number(questionNumber), answer, answeredNumbers.has(Number(questionNumber)));
        }
      }
      await uploadQueueRef.current;
      await flushRecordingRef.current();
      const response = internalId != null
        ? await mockInterviewApi.submitMyRecordedInterview(
            internalId, violationCountRef.current, stoppedForViolation,
          )
        : await mockInterviewApi.submitRecordedInterview(
            token, violationCountRef.current, stoppedForViolation,
          );
      setServerData(response);
      setSubmitted(true);
      finishAfterRecordingRef.current = false;
      setFinalizing(false);
      localStorage.removeItem(answerStorageKey(interviewKey));
      toast.success("Interview submitted", {
        description: stoppedForViolation
          ? "The interview was stopped and its answers, video, and event log were sent to the reviewer."
          : "Your answers and recording were saved. Wait for the reviewer to publish feedback.",
      });
    } catch (cause) {
      setFinalizing(false);
      reportApiError(cause, "Submission failed. Locally saved answers and video segments will be retried after reconnecting.");
    } finally {
      setUploading(false);
    }
  }, [answerDrafts, answeredNumbers, internalId, interviewKey, reportApiError, saveAnswer, submitted, token]);

  const finishInterview = useCallback((stoppedForViolation = false) => {
    terminatedForViolationRef.current = stoppedForViolation;
    finishAfterRecordingRef.current = true;
    setFinalizing(true);
    setAnswering(false);
    stopLiveSpeech();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    } else {
      void finalizeSubmission(stoppedForViolation);
    }
  }, [finalizeSubmission, stopLiveSpeech]);

  const recordViolation = useCallback(async (type: string) => {
    setError("");
    if (recorderRef.current?.state === "recording") recorderRef.current.pause();
    pauseLiveSpeech();
    setAnswering(false);
    setPausedForFocus(true);
    const description = type === "TAB_SWITCH"
      ? "Bạn đã chuyển sang tab hoặc cửa sổ khác."
      : type === "FULLSCREEN_EXIT"
        ? "Bạn đã thoát chế độ toàn màn hình."
        : type === "CAMERA_DISABLED"
          ? "Camera đã bị tắt trong lúc phỏng vấn."
          : "Camera không còn khả dụng.";
    try {
      const result = internalId != null
        ? await mockInterviewApi.recordMyRecordedInterviewViolation(internalId, type)
        : await mockInterviewApi.recordRecordedInterviewViolation(token, type);
      violationCountRef.current = result.violationCount;
      setViolationStatus({ count: result.violationCount, recorded: true });
      setViolationMessage(description);
      setShowViolationWarning(true);
      if (result.shouldTerminate) {
        terminatedForViolationRef.current = true;
        finishInterview(true);
      }
    } catch (cause) {
      const localCount = violationCountRef.current + 1;
      violationCountRef.current = localCount;
      setViolationStatus({ count: localCount, recorded: false, error: interviewErrorMessage(cause, "Không thể ghi nhận vi phạm. Vui lòng liên hệ người giám sát.") });
      setViolationMessage(description);
      setShowViolationWarning(true);
    }
  }, [finishInterview, internalId, pauseLiveSpeech, token]);

  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!recording || pausedForFocus) return;
    const timer = window.setInterval(() => setElapsedSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [pausedForFocus, recording]);

  useEffect(() => {
    try {
      localStorage.setItem(answerStorageKey(interviewKey), JSON.stringify(answerDrafts));
    } catch {
      toast.error("Local answer recovery is unavailable", {
        description: "Server-saved answers are safe, but this browser cannot store an offline draft.",
      });
    }
  }, [answerDrafts, interviewKey]);

  useEffect(() => {
    if (!answering || !recording || !currentTranscript) return;
    const timer = window.setTimeout(() => {
      void saveAnswer(currentQuestionNumber, currentTranscript, false).catch((cause) => {
        setAnswerError({
          questionNumber: currentQuestionNumber,
          message: interviewErrorMessage(cause, "The live transcript is preserved in this browser, but could not yet sync to the server."),
        });
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [answering, currentQuestionNumber, currentTranscript, recording, saveAnswer]);

  useEffect(() => {
    if (!answering || !currentTranscript) return;
    try {
      const saved = readLocalAnswers(interviewKey).answers;
      localStorage.setItem(answerStorageKey(interviewKey), JSON.stringify({
        ...saved,
        [currentQuestionNumber]: currentTranscript,
      }));
    } catch {
      toast.error("Live transcript is not being backed up locally", {
        description: "Keep this page open until the answer is saved.",
      });
    }
  }, [answering, currentQuestionNumber, currentTranscript, interviewKey]);

  useEffect(() => {
    if (!recording || secondsRemaining !== 0 || finishAfterRecordingRef.current) return;
    setTimerExpired(true);
    finishInterview(false);
  }, [finishInterview, recording, secondsRemaining]);

  useEffect(() => {
    const retryPending = () => {
      void flushRecordingRef.current().then(() => {
        if (finishAfterRecordingRef.current && recorderRef.current?.state === "inactive") {
          void finalizeSubmission(terminatedForViolationRef.current);
        }
      }).catch(() => {
        setError("Video evidence remains stored in this browser and will retry when your connection returns.");
      });
    };
    window.addEventListener("online", retryPending);
    return () => window.removeEventListener("online", retryPending);
  }, [finalizeSubmission]);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  }, [stream]);

  useEffect(() => {
    const video = preflightVideoRef.current;
    if (!video || !preflightStream || !showPreflightDialog) return;
    video.srcObject = preflightStream;
    video.onloadedmetadata = () => {
      void video.play().catch(() => {
        setPreflightError("Không thể phát hình ảnh camera. Hãy kiểm tra quyền camera của trình duyệt rồi thử lại.");
      });
    };
    void video.play().catch(() => {
      setPreflightError("Không thể phát hình ảnh camera. Hãy kiểm tra quyền camera của trình duyệt rồi thử lại.");
    });
    return () => {
      video.onloadedmetadata = null;
      video.pause();
      video.srcObject = null;
    };
  }, [preflightStream, showPreflightDialog]);

  useEffect(() => {
    if (!recording) return;
    const handleFocusLoss = () => {
      if (!document.hidden) return;
      if (recorderRef.current?.state !== "recording") return;
      recorderRef.current.pause();
      pauseLiveSpeech();
      setAnswering(false);
      setPausedForFocus(true);
      if (!focusPauseRef.current) {
        focusPauseRef.current = true;
        void recordViolation("TAB_SWITCH");
      }
    };
    document.addEventListener("visibilitychange", handleFocusLoss);
    return () => {
      document.removeEventListener("visibilitychange", handleFocusLoss);
    };
  }, [pauseLiveSpeech, recordViolation, recording]);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    if (preflightStreamRef.current !== streamRef.current) {
      preflightStreamRef.current?.getTracks().forEach((track) => track.stop());
    }
    if (audioMonitorRef.current != null) window.clearInterval(audioMonitorRef.current);
    void audioContextRef.current?.close();
  }, []);

  async function testDevices() {
    setPreflightError("");
    setDeviceCheckPassed(false);
    try {
      preflightStreamRef.current?.getTracks().forEach((track) => track.stop());
      preflightStreamRef.current = null;
      setPreflightStream(null);
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Trình duyệt này không hỗ trợ camera và micro. Hãy dùng trình duyệt mới trên HTTPS.");
      }
      const testStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (!testStream.getVideoTracks().some((track) => track.enabled && track.readyState === "live")
        || !testStream.getAudioTracks().some((track) => track.enabled && track.readyState === "live")) {
        testStream.getTracks().forEach((track) => track.stop());
        throw new Error("Không tìm thấy camera hoặc micro đang hoạt động. Hãy kiểm tra thiết bị rồi thử lại.");
      }
      preflightStreamRef.current = testStream;
      setPreflightStream(testStream);
      setDeviceCheckPassed(true);
      setError("");
    } catch (cause) {
      setPreflightError(cause instanceof Error ? cause.message : "Không thể kiểm tra camera và micro. Hãy thử lại.");
    }
  }

  function handleStartInterview() {
    if (!deviceCheckPassed) {
      setShowPreflightDialog(true);
      return;
    }
    void startRecording();
  }

  async function startRecording() {
    setError("");
    setStartingRecording(true);
    let camera: MediaStream | null = null;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("This browser cannot access the camera and microphone. Use a current browser over HTTPS.");
      }
      camera = preflightStream ?? await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      if (camera.getAudioTracks().length === 0 || !camera.getAudioTracks()[0].enabled) {
        throw new Error("A working microphone is required. Enable your microphone and try again.");
      }
      const currentInterview = internalId != null
        ? await mockInterviewApi.consentToMyRecordedInterview(internalId, aiProcessingConsent)
        : await mockInterviewApi.consentToRecordedInterview(token, aiProcessingConsent);
      setServerData(currentInterview);
      violationCountRef.current = currentInterview.focusViolationCount ?? 0;
      serverChunkCountRef.current = currentInterview.uploadedChunks ?? 0;
      const pendingChunks = await getLocalChunks(interviewKey);
      nextChunkRef.current = Math.max(serverChunkCountRef.current, ...pendingChunks.map((chunk) => chunk.index + 1));
      try {
        await flushRecordingRef.current();
      } catch {
        setError("Some saved video segments are waiting for network recovery and will be retried.");
      }
      streamRef.current = camera;
      setStream(camera);
      preflightStreamRef.current = null;
      setPreflightStream(null);
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      audioContext.createMediaStreamSource(camera).connect(analyser);
      const audioSamples = new Uint8Array(analyser.fftSize);
      audioMonitorRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(audioSamples);
      }, 1000);

      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm";
      const recorder = new MediaRecorder(camera, { mimeType });
      recorderRef.current = recorder;
      camera.getVideoTracks().forEach((track) => {
        track.addEventListener("mute", () => {
          if (recorderRef.current?.state === "recording") void recordViolation("CAMERA_DISABLED");
        });
        track.addEventListener("ended", () => {
          if (recorderRef.current?.state === "recording") void recordViolation("CAMERA_UNAVAILABLE");
        });
      });
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        const index = nextChunkRef.current++;
        uploadQueueRef.current = uploadQueueRef.current.catch(() => undefined).then(async () => {
          await saveLocalChunk({
            id: `${interviewKey}:${index}`,
            interviewKey,
            index,
            blob: event.data,
          });
          try {
            await flushRecordingRef.current();
          } catch {
            setError("A video segment is saved locally and will retry when your connection returns.");
          }
        }).catch((cause) => {
          uploadErrorRef.current = true;
          reportError(cause instanceof Error ? cause.message : "Could not preserve a local video segment.");
        });
      };
      recorder.onstop = async () => {
        stopLiveSpeech();
        camera?.getTracks().forEach((track) => track.stop());
        void audioContextRef.current?.close();
        audioContextRef.current = null;
        if (audioMonitorRef.current != null) window.clearInterval(audioMonitorRef.current);
        audioMonitorRef.current = null;
        streamRef.current = null;
        setStream(null);
        setRecording(false);
        setPausedForFocus(false);
        setUploading(true);
        await uploadQueueRef.current;
        try {
          await flushRecordingRef.current();
        } catch {
          uploadErrorRef.current = true;
        }
        setUploading(false);
        if (uploadErrorRef.current) {
          setFinalizing(false);
          reportError("Video evidence is retained locally until it can be uploaded. Reconnect and retry submission.");
          return;
        }
        if (finishAfterRecordingRef.current) {
          void finalizeSubmission(terminatedForViolationRef.current);
        }
      };
      recorder.start(5000);
      setElapsedSeconds(currentInterview.interviewStartedAt
        ? Math.max(0, Math.floor((Date.now() - Date.parse(currentInterview.interviewStartedAt)) / 1000))
        : 0);
      setRecording(true);
      setPausedForFocus(false);
    } catch (cause) {
      camera?.getTracks().forEach((track) => track.stop());
      setStream(null);
      preflightStreamRef.current = null;
      setPreflightStream(null);
      setDeviceCheckPassed(false);
      reportApiError(cause, "Could not start recording. Check your camera, microphone, and network, then try again.");
    } finally {
      setStartingRecording(false);
    }
  }

  async function resumeAfterFocus() {
    try {
      if (recorderRef.current?.state !== "paused") {
        throw new Error("Không thể tiếp tục ghi hình. Vui lòng kiểm tra lại camera và micro.");
      }
      if (!streamRef.current?.getVideoTracks().some((track) => track.readyState === "live")
        || !streamRef.current.getAudioTracks().some((track) => track.readyState === "live")) {
        throw new Error("Camera hoặc micro đã ngắt kết nối. Vui lòng tải lại trang để khôi phục thiết bị.");
      }
      recorderRef.current.resume();
      if (answering) liveSpeech.resume();
      focusPauseRef.current = false;
      setPausedForFocus(false);
      setShowViolationWarning(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không thể tiếp tục ghi hình. Vui lòng kiểm tra camera và micro.");
    }
  }

  function startAnswering() {
    if (!aiProcessingConsent) {
      setError("Enable optional AI transcription consent before recording a speech transcript.");
      return;
    }
    const existing = answerFor(currentQuestionNumber);
    setAnswerDrafts((current) => ({ ...current, [currentQuestionNumber]: existing }));
    setAnswering(true);
    liveSpeech.reset();
    liveSpeech.start();
  }

  function stopAnswering() {
    const answer = currentTranscript || answerFor(currentQuestionNumber);
    setAnswerDrafts((current) => ({ ...current, [currentQuestionNumber]: answer }));
    setAnswering(false);
    stopLiveSpeech();
    void saveAnswer(currentQuestionNumber, answer, false).catch((cause) => {
      setAnswerError({
        questionNumber: currentQuestionNumber,
        message: interviewErrorMessage(cause, "The answer is saved locally but could not sync yet."),
      });
    });
  }

  async function saveSubmittedAnswer(questionNumber: number, answer: string) {
    setAnswerDrafts((current) => ({ ...current, [questionNumber]: answer }));
    setSavingAnswerNumbers((current) => new Set(current).add(questionNumber));
    try {
      await saveAnswer(questionNumber, answer, true);
      if (!finishAfterRecordingRef.current) {
        setQuestionIndex((current) =>
          current === questionNumber - 1 ? Math.min(current + 1, questionCount - 1) : current);
      }
      toast.success(answer.trim()
        ? `Câu trả lời số ${questionNumber} đã được lưu.`
        : `Câu hỏi số ${questionNumber} đã được xác nhận không có câu trả lời.`);
    } catch (cause) {
      const message = interviewErrorMessage(cause, "Câu trả lời chưa được lưu. Hãy thử lại.");
      setAnswerError({ questionNumber, message });
      toast.error("Interview needs attention", { description: message });
    } finally {
      setSavingAnswerNumbers((current) => {
        const next = new Set(current);
        next.delete(questionNumber);
        return next;
      });
    }
  }

  function submitAnswer() {
    const answer = answerFor(currentQuestionNumber);
    if (!answer.trim()) {
      setShowEmptyAnswerWarning(true);
      return;
    }
    void saveSubmittedAnswer(currentQuestionNumber, answer);
  }

  function confirmEmptyAnswerSubmission() {
    setShowEmptyAnswerWarning(false);
    void saveSubmittedAnswer(currentQuestionNumber, "");
  }

  function requestSubmit() {
    if (answeredNumbers.size < questionCount) {
      setShowIncompleteWarning(true);
      return;
    }
    setShowSubmitConfirmation(true);
  }

  function confirmSubmission() {
    setShowIncompleteWarning(false);
    setShowSubmitConfirmation(false);
    finishInterview(false);
  }

  if (query.isPending) {
    return <main className="mx-auto max-w-3xl space-y-4 p-6"><Card><CardContent className="flex items-center justify-center gap-2 py-16 text-muted-foreground" role="status"><LoaderCircle className="size-4 animate-spin" />Loading invitation…</CardContent></Card></main>;
  }
  if (query.isError || !data) {
    return <main className="mx-auto max-w-3xl space-y-4 p-6"><Button variant="ghost" asChild><Link to={backPath}><ArrowLeft className="mr-2 size-4" />{backLabel}</Link></Button><Card><CardContent className="py-12 text-center"><AlertCircle className="mx-auto size-8" /><h1 className="mt-3 text-xl font-semibold">Invitation unavailable</h1><p className="mt-2 text-sm text-muted-foreground">This invitation may have expired, been cancelled, or already submitted.</p></CardContent></Card></main>;
  }

  const unanswered = data.questions.flatMap((_, index) =>
    answeredNumbers.has(index + 1) ? [] : [index + 1]);
  const responseStep = completed ? 3 : recording ? 2 : 1;
  const savingCurrentAnswer = savingAnswerNumbers.has(currentQuestionNumber);

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-8">
      {recording || uploading
        ? <Button variant="ghost" className="-ml-3" disabled><ArrowLeft className="mr-2 size-4" />{backLabel}</Button>
        : <Button variant="ghost" className="-ml-3" asChild><Link to={backPath}><ArrowLeft className="mr-2 size-4" />{backLabel}</Link></Button>}
      <header className="relative isolate overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-800 via-slate-950 to-black px-5 py-6 text-white shadow-sm sm:px-7 sm:py-7">
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            <Badge variant="outline" className="border-slate-600 bg-white/5 text-slate-200">RECORDED MOCK INTERVIEW</Badge>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{data.interviewTypeName}</h1>
              <p className="mt-2 text-sm text-slate-300">Hello {data.recipientName}. Answer each question clearly while the camera records.</p>
            </div>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-sm">
            <p className="font-semibold tabular-nums">{questionCount} questions</p>
            <p className="mt-1 text-xs text-slate-300">{data.durationMinutes} minute limit · camera and tab monitoring enabled</p>
          </div>
        </div>
      </header>

      <ol aria-label="Interview response progress" className="grid gap-2 sm:grid-cols-3">
        {["Consent and setup", "Answer questions", "Submitted"].map((label, index) => {
          const number = index + 1;
          return <li key={label} aria-current={responseStep === number ? "step" : undefined} className={`flex items-center gap-3 rounded-xl border p-3 text-sm ${responseStep === number ? "border-slate-900 bg-slate-50 font-medium dark:border-slate-100 dark:bg-slate-900" : "text-muted-foreground"}`}><span className="grid size-8 place-items-center rounded-full border">{responseStep > number ? <Check className="size-4" /> : number}</span>{label}</li>;
        })}
      </ol>

      {completed ? (
        <section className="space-y-5">
          <Card className="rounded-2xl border-slate-300 bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900/50">
            <CardContent className="flex items-start gap-4 py-7">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl border bg-background"><CheckCircle2 className="size-5" /></span>
              <div><h2 className="font-semibold">Interview submitted</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">Your answers, video evidence, and event log have been sent to the reviewer. Wait for the reviewer to publish feedback.</p></div>
            </CardContent>
          </Card>
          {data.failureReason && <Card><CardContent className="flex items-start gap-2 p-4 text-sm"><AlertCircle className="mt-0.5 size-4 shrink-0" /><span>{data.failureReason}</span></CardContent></Card>}
          {data.feedbackPublishedAt ? (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle>Published interview result</CardTitle><CardDescription>Published {new Date(data.feedbackPublishedAt).toLocaleString()}</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                {data.overallPercent != null && <div className="rounded-xl border p-4"><p className="text-xs text-muted-foreground">Overall score</p><p className="mt-1 text-2xl font-semibold">{data.overallPercent.toFixed(1)}%</p></div>}
                {data.overallFeedback && <div className="rounded-xl border p-4"><p className="text-xs text-muted-foreground">Reviewer feedback</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{data.overallFeedback}</p></div>}
                {data.questions.map((question, index) => {
                  const score = data.questionScores.find((item) => item.questionNumber === index + 1);
                  const answer = data.answers.find((item) => item.questionNumber === index + 1);
                  return <article key={`${index}-${question}`} className="space-y-2 rounded-xl border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-medium">Question {index + 1}: {question}</h3>{score && <Badge variant="outline">{score.score ?? "—"} / 5</Badge>}</div>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{answer?.answer || "No transcript saved."}</p>
                    {score?.feedback && <p className="whitespace-pre-wrap border-t pt-2 text-sm">{score.feedback}</p>}
                  </article>;
                })}
                {data.recommendation && <p className="rounded-xl border p-4 text-sm"><span className="font-medium">Recommendation:</span> {data.recommendation}</p>}
              </CardContent>
            </Card>
          ) : <Card><CardContent className="p-5 text-sm text-muted-foreground">The reviewer has not published the result yet. Your score will appear here after publication.</CardContent></Card>}
          <Button asChild><Link to={backPath}>{internalId != null ? "Return to my interviews" : "Finish"}</Link></Button>
        </section>
      ) : (
        <>
          {!recording && finishAfterRecordingRef.current ? (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle>Submitting interview</CardTitle><CardDescription>Your interview has ended. Keep this page open until your answers and video have been submitted.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {error && <p role="alert" className="rounded-lg border p-3 text-sm">{error}</p>}
                {finalizing || uploading
                  ? <p role="status" className="text-sm text-muted-foreground">Saving answers and video…</p>
                  : <Button onClick={() => finishInterview(terminatedForViolationRef.current)}>Retry submission</Button>}
              </CardContent>
            </Card>
          ) : !recording && (
            <Card className="rounded-2xl">
              <CardHeader><CardTitle className="flex items-center gap-2"><Camera className="size-5" />Prepare for the interview</CardTitle><CardDescription>{data.interviewStartedAt ? "Continue your in-progress interview. The original server-side deadline continues after refresh." : "Check the instructions and consent, then start once. Your timer begins when the server accepts your consent."}</CardDescription></CardHeader>
              <CardContent className="space-y-4">
                <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
                  <li>Your camera recording runs throughout the interview and uploads in recoverable segments.</li>
                  <li>Questions appear only after recording starts. Answer by speaking; the transcript appears as you speak when AI transcription consent is enabled.</li>
                  <li>Switching tabs or losing camera access pauses the interview. Repeated violations may end the interview.</li>
                  <li>Browser controls cannot prevent other apps from opening, and this page does not perform face counting.</li>
                </ul>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm">
                  <input className="mt-1 size-4 accent-slate-900" type="checkbox" checked={recordingConsent} onChange={(event) => setRecordingConsent(event.target.checked)} />
                  <span><strong>Required: recording consent.</strong> I agree to record my answers with camera and microphone. Authorized reviewers can access the video for up to 30 days.</span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm">
                  <input className="mt-1 size-4 accent-slate-900" type="checkbox" checked={aiProcessingConsent} onChange={(event) => setAiProcessingConsent(event.target.checked)} />
                  <span><strong>Optional: speech-to-text and AI review suggestions.</strong> The browser speech service processes your spoken answers into text. Gemini may prepare reviewer-only scoring suggestions after submission.</span>
                </label>
                {localStorageError && <p role="status" className="text-xs text-muted-foreground">{localStorageError}</p>}
                {data.startsAt && Date.parse(data.startsAt) > clockNow && <p role="status" className="rounded-lg border p-3 text-sm">This invitation opens {new Date(data.startsAt).toLocaleString()}.</p>}
                {deviceCheckPassed && !startAllowed && data.startsAt && <p role="status" className="rounded-lg border p-3 text-sm">Camera and microphone check passed. You can start the interview when this invitation opens.</p>}
                {invitationExpired && <p role="alert" className="rounded-lg border p-3 text-sm">This interview invitation has expired.</p>}
                <div className="flex flex-wrap gap-2">
                  <Button disabled={!recordingConsent || invitationExpired || data.status === "SUBMITTED" || startingRecording || (deviceCheckPassed && !startAllowed)} onClick={handleStartInterview}>
                    {startingRecording ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <Play className="mr-2 size-4" />}
                    {startingRecording ? "Starting interview…" : "Bắt đầu phỏng vấn"}
                  </Button>
                </div>
                {data.interviewStartedAt && <p role="status" className="text-xs text-muted-foreground">Your remaining time is calculated from the original start time; refreshing does not reset the timer.</p>}
              </CardContent>
            </Card>
          )}

          {recording && (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
              <Card className="overflow-hidden rounded-3xl shadow-sm">
                <CardHeader className="border-b bg-slate-50/80 p-5 dark:bg-slate-900/50 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Interview question</p>
                      <CardTitle>Question {currentQuestionNumber} of {questionCount}</CardTitle>
                    </div>
                    <span className="rounded-full border bg-background px-3 py-1 text-xs font-medium">
                      {answeredNumbers.has(currentQuestionNumber) ? "Đã xác nhận" : "Chưa xác nhận"}
                    </span>
                  </div>
                  <CardDescription className="mt-2">Answer by speaking only. Stop the microphone to review the transcript, then save the answer. You may revisit questions until submitting.</CardDescription>
                </CardHeader>
                <CardContent className="p-5 sm:p-7">
                  <div key={currentQuestionNumber} className="space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none">
                    <div className="rounded-2xl border bg-slate-50 p-5 dark:bg-slate-900/70 sm:p-6">
                      <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Question {String(currentQuestionNumber).padStart(2, "0")}</p>
                      <p className="min-h-24 whitespace-pre-wrap text-lg font-medium leading-8">{data.questions[questionIndex]}</p>
                    </div>
                    <section aria-label={`Spoken answer for question ${currentQuestionNumber}`} className="min-h-40 rounded-2xl border bg-background p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
                        <span className="flex items-center gap-2"><Mic className="size-4" />Live speech transcript</span>
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">{answering && liveSpeech.status === "listening" ? `Listening · ${speechLanguage}` : liveSpeech.status === "unsupported" ? "Not supported in this browser" : liveSpeech.status === "error" ? "Reconnecting or unavailable" : "Microphone stopped"}</span>
                      </div>
                      <p aria-live="polite" className="mt-4 whitespace-pre-wrap text-sm leading-7">
                        {visibleAnswer || (aiProcessingConsent ? "Your spoken words will appear here." : "Enable optional speech-to-text consent to display a transcript. Your video recording can still capture spoken answers.")}
                      </p>
                      {liveSpeech.status === "error" && <p className="mt-3 text-xs text-muted-foreground">Speech recognition is retrying after a connection interruption. If it does not resume, check browser microphone permission and internet access, then record the answer again.</p>}
                      {!aiProcessingConsent && <p className="mt-3 text-xs text-muted-foreground">Speech transcription requires the optional consent above.</p>}
                    </section>
                    {data.answers.find((answer) => answer.questionNumber === currentQuestionNumber)?.updatedAt && <p className="text-xs text-muted-foreground">Last saved {new Date(data.answers.find((answer) => answer.questionNumber === currentQuestionNumber)!.updatedAt).toLocaleTimeString()}</p>}
                    <div className="flex flex-wrap gap-3">
                      {!answering
                        ? <Button className="min-h-11" disabled={!recording || pausedForFocus || finalizing || savingCurrentAnswer || !aiProcessingConsent} onClick={startAnswering}><Mic className="mr-2 size-4" />{answeredNumbers.has(currentQuestionNumber) ? "Record answer again" : "Record spoken answer"}</Button>
                        : <Button className="min-h-11" variant="outline" disabled={pausedForFocus || finalizing} onClick={stopAnswering}><Mic className="mr-2 size-4" />Stop recording answer</Button>}
                      <Button className="min-h-11" variant="secondary" disabled={!recording || answering || pausedForFocus || finalizing || savingCurrentAnswer} onClick={submitAnswer}>
                        {savingCurrentAnswer ? <LoaderCircle className="mr-2 size-4 animate-spin motion-reduce:animate-none" /> : <CheckCircle2 className="mr-2 size-4" />}{savingCurrentAnswer ? "Đang lưu câu trả lời…" : "Xác nhận nộp câu trả lời"}
                      </Button>
                    </div>
                    {answeredNumbers.has(currentQuestionNumber) && answerError?.questionNumber !== currentQuestionNumber && (
                      <p role="status" className="rounded-xl border bg-slate-50 p-3 text-sm text-muted-foreground dark:bg-slate-900/50">
                        Câu trả lời số {currentQuestionNumber} đã được xác nhận trên máy chủ. Nếu ghi âm lại, hãy xác nhận để lưu câu trả lời mới.
                      </p>
                    )}
                    {answerError?.questionNumber === currentQuestionNumber && <p role="alert" className="rounded-xl border p-3 text-sm text-muted-foreground">{answerError.message}</p>}
                    {error && <p role="alert" className="rounded-xl border p-3 text-sm text-muted-foreground">{error}</p>}
                  </div>
                </CardContent>
              </Card>

              <aside className="flex flex-col gap-4">
                <Card role="region" aria-label="Interview progress and submission" className="rounded-2xl">
                  <CardContent className="space-y-4 p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium"><Clock3 className="size-4" />Time remaining</span>
                      <span className="font-mono text-xl font-semibold tabular-nums">{formatRemaining(secondsRemaining)}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{secondsRemaining == null ? "The timer starts when the interview begins." : `Elapsed ${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, "0")}`}</p>
                    <div className="space-y-2 border-t pt-4">
                      <div className="flex items-center justify-between gap-2 text-sm font-medium"><span className="flex items-center gap-2"><ListChecks className="size-4" />Question navigation</span><span className="tabular-nums">{answeredNumbers.size} / {questionCount}</span></div>
                      <div role="progressbar" aria-label="Submitted answers" aria-valuemin={0} aria-valuemax={questionCount} aria-valuenow={answeredNumbers.size} className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div className="h-full rounded-full bg-slate-900 transition-[width] duration-300 motion-reduce:transition-none dark:bg-slate-100" style={{ width: `${questionCount ? (answeredNumbers.size / questionCount) * 100 : 0}%` }} />
                      </div>
                      <p className="text-xs leading-5 text-muted-foreground">Đã xác nhận: ô có dấu ✓. Chọn lại một câu để xem hoặc ghi âm lại.</p>
                    </div>
                    <div className="grid grid-cols-5 gap-2" aria-label="Question navigation">
                      {data.questions.map((_, index) => {
                        const number = index + 1;
                        const isDone = answeredNumbers.has(number);
                        return <Button key={number} size="sm" variant="outline" className={`relative h-10 tabular-nums transition-transform motion-reduce:transition-none ${isDone ? "border-slate-900 bg-slate-900 text-white hover:bg-slate-800 hover:text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200" : "bg-background"} ${questionIndex === index ? "ring-2 ring-slate-500 ring-offset-2 ring-offset-background" : ""}`} aria-label={`Question ${number}${isDone ? ", answered" : ""}`} aria-current={questionIndex === index ? "step" : undefined} disabled={!recording || finalizing} onClick={() => { if (answering) stopAnswering(); setQuestionIndex(index); }}>
                          {number}{isDone && <Check aria-hidden="true" className="absolute right-1 top-1 size-3" />}
                        </Button>;
                      })}
                    </div>
                    <div className="flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                      <span>Submitted answers</span><span>{answeredNumbers.size} / {questionCount}</span>
                    </div>
                    <Button className="w-full" onClick={requestSubmit} disabled={!recording || finalizing || uploading || savingAnswerNumbers.size > 0}>
                      <Send className="mr-2 size-4" />Submit interview
                    </Button>
                    <p className="text-xs leading-5 text-muted-foreground">Confirm each answer to save it before ending the interview.</p>
                  </CardContent>
                </Card>
                <Card className="rounded-2xl lg:flex-1">
                  <CardHeader className="p-5 pb-2"><CardTitle className="flex items-center gap-2 text-base"><Video className="size-4" />Camera</CardTitle></CardHeader>
                  <CardContent className="space-y-3 p-5 pt-2">
                    {stream ? <video ref={videoRef} className="aspect-video w-full rounded-xl bg-black object-cover" autoPlay muted playsInline aria-label="Live interview recording" /> : <div className="grid aspect-video w-full place-items-center rounded-xl border border-dashed text-sm text-muted-foreground">Camera preview is unavailable</div>}
                    <div className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
                      <span className={`size-2 rounded-full ${recording && !pausedForFocus ? "animate-pulse bg-slate-200 motion-reduce:animate-none" : "bg-slate-500"}`} />
                      {pausedForFocus ? "Recording paused" : recording ? "Recording" : "Not recording"}
                    </div>
                    {pausedForFocus && <p className="text-xs text-muted-foreground">Xác nhận tiếp tục trong hộp thoại cảnh báo để tiếp tục ghi hình.</p>}
                    {finalizing && <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Saving video…</p>}
                    {!navigator.onLine && <p role="status" className="rounded-lg border p-3 text-xs text-muted-foreground">Offline: video chunks are queued and will upload when reconnected.</p>}
                  </CardContent>
                </Card>
              </aside>
            </div>
          )}

        </>
      )}

      <Dialog open={showPreflightDialog} onOpenChange={setShowPreflightDialog}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] min-w-0 grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-2xl">
          <DialogHeader className="min-w-0 pr-10">
            <DialogTitle>Test camera and microphone</DialogTitle>
            <DialogDescription>Hãy kiểm tra camera và micro. Bạn chỉ có thể bắt đầu phỏng vấn sau khi kiểm tra thành công.</DialogDescription>
          </DialogHeader>
          {preflightStream
            ? <video ref={preflightVideoRef} className="aspect-video max-h-[50vh] w-full min-w-0 rounded-xl bg-black object-contain" autoPlay muted playsInline aria-label="Camera and microphone test" />
            : <div className="grid aspect-video max-h-[50vh] w-full min-w-0 place-items-center rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">Ấn “Kiểm tra camera và micro” để xem hình ảnh và xác nhận thiết bị.</div>}
          {preflightError && <p role="alert" className="rounded-lg border p-3 text-sm">{preflightError}</p>}
          <DialogFooter className="min-w-0 sm:flex-wrap">
            <Button type="button" variant="outline" className="h-auto min-h-10 max-w-full whitespace-normal" disabled={startingRecording || invitationExpired} onClick={() => void testDevices()}>
              <Camera className="mr-2 size-4" /><Mic className="mr-2 size-4" />{deviceCheckPassed ? "Kiểm tra lại camera và micro" : "Kiểm tra camera và micro"}
            </Button>
            <Button type="button" disabled={!deviceCheckPassed || startingRecording} onClick={() => setShowPreflightDialog(false)}>Tiếp tục</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showIncompleteWarning} onOpenChange={setShowIncompleteWarning}>
        <DialogContent>
          <DialogHeader><DialogTitle>Some questions are unanswered</DialogTitle><DialogDescription>{unanswered.join(", ")} are not submitted. Submit anyway? You can return to the questions instead.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setShowIncompleteWarning(false)}>Return to questions</Button><Button onClick={confirmSubmission}>Submit anyway</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showEmptyAnswerWarning} onOpenChange={setShowEmptyAnswerWarning}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chưa có câu trả lời</DialogTitle>
            <DialogDescription>
              Bạn chưa trả lời câu {currentQuestionNumber}. Bạn có muốn nộp câu này để tiếp tục không? Câu trả lời trống sẽ không có điểm.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setShowEmptyAnswerWarning(false)}>Quay lại câu hỏi</Button>
            <Button type="button" onClick={confirmEmptyAnswerSubmission}>Nộp câu hỏi trống</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showSubmitConfirmation} onOpenChange={setShowSubmitConfirmation}>
        <DialogContent>
          <DialogHeader><DialogTitle>Submit the interview?</DialogTitle><DialogDescription>Your answers and video will be finalized. You will not be able to change them after submission.</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setShowSubmitConfirmation(false)}>Keep working</Button><Button onClick={confirmSubmission}>Confirm submission</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showViolationWarning} onOpenChange={() => undefined}>
        <DialogContent
          showCloseButton={false}
          overlayClassName="bg-black/80 backdrop-blur-sm"
          className="w-[calc(100vw-2rem)] max-w-2xl border-slate-600 p-8 shadow-2xl sm:max-w-2xl"
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle className="text-2xl">Cảnh báo vi phạm quy định phỏng vấn</DialogTitle>
            <DialogDescription className="text-base leading-7">
              {violationMessage}
            </DialogDescription>
          </DialogHeader>
          {violationStatus && (
            <div className="space-y-3 rounded-xl border bg-slate-50 p-4 text-sm dark:bg-slate-900">
              {violationStatus.recorded ? (
                <>
                  <p className="font-semibold">Số lần vi phạm: {violationStatus.count} / {data.violationLimit}</p>
                  {terminatedForViolationRef.current
                    ? <p>{submitted ? "Phỏng vấn đã kết thúc và kết quả đã được lưu trên hệ thống." : error && !finalizing && !uploading ? "Chưa thể lưu toàn bộ kết quả. Hãy kiểm tra kết nối và thử nộp lại." : "Phỏng vấn đang kết thúc; câu trả lời và video đang được lưu để người đánh giá xem xét."}</p>
                    : <p>Còn {Math.max(0, data.violationLimit - violationStatus.count)} lần vi phạm nữa trước khi phỏng vấn kết thúc. Khi đó, hệ thống sẽ gửi phần đã làm cho người đánh giá; kết quả sẽ phản ánh phần bạn đã hoàn thành.</p>}
                </>
              ) : (
                <><p>Chưa thể đồng bộ lần vi phạm này với máy chủ. Không thể xác định chính xác số lần còn lại.</p><p>{violationStatus.error}</p></>
              )}
            </div>
          )}
          <DialogFooter>
            <Button className="min-h-11 px-6" onClick={() => terminatedForViolationRef.current ? setShowViolationWarning(false) : void resumeAfterFocus()}>
              {terminatedForViolationRef.current ? "Tôi đã hiểu" : "Tôi đã hiểu và tiếp tục phỏng vấn"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>      <Dialog open={timerExpired} onOpenChange={setTimerExpired}>
        <DialogContent>
          <DialogHeader><DialogTitle>Interview time is over</DialogTitle><DialogDescription>Your saved answers and video are being submitted. The reviewer will see the work completed before time ran out.</DialogDescription></DialogHeader>
          <DialogFooter><Button onClick={() => setTimerExpired(false)}>Understood</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
