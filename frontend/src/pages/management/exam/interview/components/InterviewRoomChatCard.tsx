import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquareText, Send } from "lucide-react";
import { toast } from "sonner";

import { interviewSessionApi } from "@/api/features/interview-session.api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { InterviewRoomMessageDTO } from "@/types/features/interview-session";

interface InterviewRoomChatCardProps {
    sessionId: number;
    enabled: boolean;
    disabled?: boolean;
}

function formatMessageTime(iso?: string | null) {
    if (!iso) return "";
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function InterviewRoomChatCard({
    sessionId,
    enabled,
    disabled = false,
}: InterviewRoomChatCardProps) {
    const queryClient = useQueryClient();
    const [draft, setDraft] = useState("");
    const scrollRef = useRef<HTMLDivElement | null>(null);

    const hasApi = typeof interviewSessionApi.listRoomMessages === "function";

    const messagesQuery = useQuery<InterviewRoomMessageDTO[]>({
        queryKey: ["live-interview-room-messages", sessionId],
        queryFn: () => interviewSessionApi.listRoomMessages(sessionId),
        enabled: enabled && hasApi && sessionId > 0,
        retry: false,
        refetchInterval: disabled ? false : 2500,
    });

    const messages = messagesQuery.data ?? [];

    useEffect(() => {
        const el = scrollRef.current;
        if (!el) return;
        el.scrollTop = el.scrollHeight;
    }, [messages.length]);

    const sendMutation = useMutation({
        mutationFn: (text: string) => interviewSessionApi.sendRoomMessage(sessionId, text),
        onSuccess: (created) => {
            setDraft("");
            queryClient.setQueryData<InterviewRoomMessageDTO[]>(
                ["live-interview-room-messages", sessionId],
                (prev) => (prev ? [...prev, created] : [created]),
            );
        },
        onError: () => {
            toast.error("Unable to send comment right now.");
        },
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const text = draft.trim();
        if (!text || disabled || sendMutation.isPending) return;
        if (typeof interviewSessionApi.sendRoomMessage !== "function") return;
        sendMutation.mutate(text);
    };

    return (
        <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b pb-3">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <MessageSquareText className="size-4 text-muted-foreground" />
                    Room Comments / Chat
                </CardTitle>
                <Badge variant="outline" className="text-[11px]">
                    {messages.length}
                </Badge>
            </CardHeader>
            <CardContent className="space-y-3 pt-3">
                <div
                    ref={scrollRef}
                    className="max-h-60 min-h-28 space-y-2 overflow-y-auto rounded-lg border bg-muted/20 p-2.5"
                >
                    {messages.length === 0 ? (
                        <p className="py-6 text-center text-xs text-muted-foreground">
                            No comments yet. Send a message so both sides can reply during the call.
                        </p>
                    ) : (
                        messages.map((msg) => (
                            <div
                                key={msg.id}
                                className={`flex flex-col ${
                                    msg.fromMe ? "items-end" : "items-start"
                                }`}
                            >
                                <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                                    <span className="font-medium text-foreground">
                                        {msg.fromMe ? "You" : msg.senderName || "User"}
                                    </span>
                                    <Badge variant="outline" className="h-4 px-1 text-[9px]">
                                        {msg.senderRole === "HOST" ? "Host" : "Participant"}
                                    </Badge>
                                    {msg.sentAt && <span>{formatMessageTime(msg.sentAt)}</span>}
                                </div>
                                <div
                                    className={`max-w-[88%] whitespace-pre-wrap break-words rounded-lg px-2.5 py-1.5 text-xs ${
                                        msg.fromMe
                                            ? "bg-primary text-primary-foreground"
                                            : "border bg-background text-foreground"
                                    }`}
                                >
                                    {msg.messageText}
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <form onSubmit={handleSubmit} className="flex items-center gap-2">
                    <Input
                        aria-label="Room comment message"
                        className="h-8 text-xs"
                        placeholder={
                            disabled
                                ? "Chat closed after session ended"
                                : "Write a comment or message..."
                        }
                        disabled={disabled || sendMutation.isPending}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                    />
                    <Button
                        type="submit"
                        size="sm"
                        className="h-8 shrink-0 px-3 text-xs"
                        disabled={disabled || !draft.trim() || sendMutation.isPending}
                    >
                        <Send className="mr-1 size-3.5" />
                        Send
                    </Button>
                </form>
            </CardContent>
        </Card>
    );
}
