import axiosInstance from "@/api/axios";
import { ICE_SERVERS, preferVp8 } from "@/lib/exam-supervisor-rtc";

export { ICE_SERVERS, preferVp8 };

const API_URL =
    (import.meta.env.VITE_API_URL as string | undefined) ||
    "http://localhost:8080/api";

const WS_BASE =
    (import.meta.env.VITE_WS_URL as string | undefined) ||
    API_URL.replace(/\/api\/?$/, "").replace(/^http/, "ws");

export type InterviewSignalingRole = "STUDENT" | "INTERVIEWER";
export type InterviewSignalingState = "connecting" | "open" | "closed" | "denied";

export interface InterviewSignalingMessage {
    type: string;
    payload?: unknown;
}

export interface InterviewSignalingClient {
    send: (message: InterviewSignalingMessage) => void;
    restart: () => void;
    close: () => void;
}

/**
 * WebSocket signaling for 2-way live exam interviews using one-time tickets.
 * Messages are processed sequentially so offer/answer/ice never race.
 */
export function connectInterviewSignaling(options: {
    attemptId: number;
    role: InterviewSignalingRole;
    onState: (state: InterviewSignalingState) => void;
    onMessage: (message: InterviewSignalingMessage) => void | Promise<void>;
}): InterviewSignalingClient {
    const { attemptId, role, onState, onMessage } = options;

    let disposed = false;
    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;
    let retries = 0;
    let chain: Promise<unknown> = Promise.resolve();

    const scheduleRetry = () => {
        if (disposed) return;
        window.clearTimeout(retryTimer);
        const delay = Math.min(1000 * 2 ** retries, 10_000);
        retries += 1;
        retryTimer = window.setTimeout(() => void open(), delay);
    };

    const open = async () => {
        if (disposed) return;
        onState("connecting");

        try {
            const { data } = await axiosInstance.post<{ ticket: string }>(
                "/exam-interview/signaling-ticket",
                { attemptId, role },
            );

            if (disposed) return;

            const socket = new WebSocket(
                `${WS_BASE}/ws/exam-interview?ticket=${encodeURIComponent(data.ticket)}`,
            );
            ws = socket;

            socket.onopen = () => {
                retries = 0;
                onState("open");
            };

            socket.onmessage = (event) => {
                let message: InterviewSignalingMessage;
                try {
                    message = JSON.parse(String(event.data)) as InterviewSignalingMessage;
                } catch {
                    return;
                }
                chain = chain
                    .then(() => onMessage(message))
                    .catch((error) =>
                        console.warn("[exam-interview] signaling handler error", error),
                    );
            };

            socket.onclose = () => {
                if (ws === socket) ws = null;
                if (disposed) return;
                onState("closed");
                scheduleRetry();
            };
        } catch (error) {
            const status = (error as { response?: { status?: number } })?.response?.status;
            if (status && status >= 400 && status < 500) {
                onState("denied");
                return;
            }
            onState("closed");
            scheduleRetry();
        }
    };

    void open();

    return {
        send: (message) => {
            if (ws?.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify(message));
            }
        },
        restart: () => {
            ws?.close();
        },
        close: () => {
            disposed = true;
            window.clearTimeout(retryTimer);
            ws?.close();
            ws = null;
        },
    };
}
