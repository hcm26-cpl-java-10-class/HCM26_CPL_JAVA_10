import axiosInstance from "@/api/axios";
import { ICE_SERVERS, preferVp8 } from "@/lib/exam-supervisor-rtc";

export { ICE_SERVERS, preferVp8 };

const API_URL =
    (import.meta.env.VITE_API_URL as string | undefined) ||
    "http://localhost:8080/api";

const WS_BASE =
    (import.meta.env.VITE_WS_URL as string | undefined) ||
    API_URL.replace(/\/api\/?$/, "").replace(/^http/, "ws");

export type LiveInterviewRole = "STUDENT" | "TEACHER";
export type LiveInterviewSignalingState = "connecting" | "open" | "closed" | "denied";

export interface LiveInterviewSignalingMessage {
    type: string;
    payload?: unknown;
}

export interface LiveInterviewSignalingClient {
    send: (message: LiveInterviewSignalingMessage) => void;
    restart: () => void;
    close: () => void;
}

/**
 * WebSocket signaling for 1-1 standalone Live Interview sessions using one-time tickets.
 * Reuses shared ICE_SERVERS and preferVp8 helpers from exam-supervisor-rtc.
 */
export function connectLiveInterviewSignaling(options: {
    sessionId: number;
    participantId: number;
    role: LiveInterviewRole;
    onState: (state: LiveInterviewSignalingState) => void;
    onMessage: (message: LiveInterviewSignalingMessage) => void | Promise<void>;
}): LiveInterviewSignalingClient {
    const { sessionId, participantId, role, onState, onMessage } = options;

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
                `/interviews/${sessionId}/participants/${participantId}/signaling-ticket`,
                { role },
            );

            if (disposed) return;

            const socket = new WebSocket(
                `${WS_BASE}/ws/live-interview?ticket=${encodeURIComponent(data.ticket)}`,
            );
            ws = socket;

            socket.onopen = () => {
                retries = 0;
                onState("open");
            };

            socket.onmessage = (event) => {
                let message: LiveInterviewSignalingMessage;
                try {
                    message = JSON.parse(String(event.data)) as LiveInterviewSignalingMessage;
                } catch {
                    return;
                }
                chain = chain
                    .then(() => onMessage(message))
                    .catch((error) =>
                        console.warn("[live-interview] signaling handler error", error),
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
