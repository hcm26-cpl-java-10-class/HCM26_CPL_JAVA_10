import axiosInstance from "@/api/axios";
import { ICE_SERVERS, preferVp8 } from "@/lib/exam-supervisor-rtc";

export { ICE_SERVERS, preferVp8 };

const API_URL =
    (import.meta.env.VITE_API_URL as string | undefined) ||
    "http://localhost:8080/api";

const WS_BASE =
    (import.meta.env.VITE_WS_URL as string | undefined) ||
    API_URL.replace(/\/api\/?$/, "").replace(/^http/, "ws");

export type GroupSignalingState = "connecting" | "open" | "closed" | "denied";

export interface GroupPeerDescriptor {
    peerKey: string;
    role: "TEACHER" | "STUDENT";
    userId: number;
    participantId?: number | null;
    displayName: string;
}

export interface GroupSignalingMessage {
    type: string;
    from?: string;
    to?: string;
    selfPeerKey?: string;
    payload?: unknown;
}

export interface GroupSignalingClient {
    send: (message: GroupSignalingMessage) => void;
    restart: () => void;
    close: () => void;
}

/**
 * WebSocket signaling client for GROUP / Class multi-peer WebRTC meetings.
 */
export function connectGroupInterviewSignaling(options: {
    sessionId: number;
    onState: (state: GroupSignalingState) => void;
    onMessage: (message: GroupSignalingMessage) => void | Promise<void>;
}): GroupSignalingClient {
    const { sessionId, onState, onMessage } = options;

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
                `/interviews/${sessionId}/group-signaling-ticket`,
            );
            if (disposed) return;

            const socket = new WebSocket(
                `${WS_BASE}/ws/live-interview-group?ticket=${encodeURIComponent(data.ticket)}`,
            );
            ws = socket;

            socket.onopen = () => {
                retries = 0;
                onState("open");
            };

            socket.onmessage = (event) => {
                let message: GroupSignalingMessage;
                try {
                    message = JSON.parse(String(event.data)) as GroupSignalingMessage;
                } catch {
                    return;
                }
                chain = chain
                    .then(() => onMessage(message))
                    .catch((error) =>
                        console.warn("[group-interview] signaling handler error", error),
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
