import { useCallback, useEffect, useState } from "react";

export const READING_LESSON_MIN_SECONDS = 30;

type Options = {
  lessonId?: number;
  requiresMedia: boolean;
  bypass: boolean;
};

export function useLessonCompletionGate({ lessonId, requiresMedia, bypass }: Options) {
  const [endedLessonId, setEndedLessonId] = useState<number>();
  const [elapsed, setElapsed] = useState<{ lessonId?: number; seconds: number }>({ seconds: 0 });

  const needsTimer = !bypass && !requiresMedia && lessonId != null;

  useEffect(() => {
    setElapsed({ lessonId, seconds: 0 });
    if (!needsTimer) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setElapsed((prev) =>
        prev.lessonId === lessonId ? { lessonId, seconds: prev.seconds + 1 } : prev,
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lessonId, needsTimer]);

  const markMediaEnded = useCallback(() => {
    if (lessonId != null) setEndedLessonId(lessonId);
  }, [lessonId]);

  const seconds = elapsed.lessonId === lessonId ? elapsed.seconds : 0;
  const secondsLeft = Math.max(0, READING_LESSON_MIN_SECONDS - seconds);

  if (bypass) return { canComplete: true, secondsLeft: 0, waitingForMedia: false, markMediaEnded };
  if (requiresMedia) {
    const ended = endedLessonId === lessonId;
    return { canComplete: ended, secondsLeft: 0, waitingForMedia: !ended, markMediaEnded };
  }
  return { canComplete: secondsLeft === 0, secondsLeft, waitingForMedia: false, markMediaEnded };
}
