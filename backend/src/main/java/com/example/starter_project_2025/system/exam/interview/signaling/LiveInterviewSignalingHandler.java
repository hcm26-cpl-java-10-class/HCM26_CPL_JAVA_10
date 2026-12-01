package com.example.starter_project_2025.system.exam.interview.signaling;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
@RequiredArgsConstructor
public class LiveInterviewSignalingHandler extends TextWebSocketHandler {

    private static final int MAX_MESSAGE_CHARS = 64 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of(
            "offer",
            "answer",
            "ice",
            "media-state",
            "call-ended"
    );

    private final ObjectMapper objectMapper;

    private final ConcurrentHashMap<String, LiveRoom> rooms = new ConcurrentHashMap<>();

    public static String roomKey(Long sessionId, Long participantId) {
        return sessionId + ":" + participantId;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        var ticket = (LiveInterviewSignalingTicketService.LiveInterviewSignalingTicket)
                session.getAttributes().get(LiveInterviewWebSocketHandshakeInterceptor.TICKET_ATTRIBUTE);

        if (ticket == null) {
            session.close(CloseStatus.NOT_ACCEPTABLE);
            return;
        }

        String key = roomKey(ticket.sessionId(), ticket.participantId());
        session.getAttributes().put("roomKey", key);
        session.getAttributes().put("role", ticket.role());

        LiveRoom room = rooms.computeIfAbsent(key, ignored -> new LiveRoom());

        synchronized (room) {
            if ("STUDENT".equals(ticket.role())) {
                closeIfOpen(room.student);
                room.student = session;
            } else {
                closeIfOpen(room.teacher);
                room.teacher = session;
            }

            if (isOpen(room.student) && isOpen(room.teacher)) {
                send(room.teacher, "peer-joined", null);
                send(room.student, "peer-joined", null);
                send(room.student, "request-offer", null);
            }
        }
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
        if (message.getPayloadLength() > MAX_MESSAGE_CHARS) {
            session.close(CloseStatus.TOO_BIG_TO_PROCESS);
            return;
        }

        JsonNode json;
        try {
            json = objectMapper.readTree(message.getPayload());
        } catch (Exception ex) {
            session.close(CloseStatus.BAD_DATA);
            return;
        }

        String type = json.path("type").asText();
        if (!ALLOWED_TYPES.contains(type)) {
            session.close(CloseStatus.NOT_ACCEPTABLE);
            return;
        }

        String key = (String) session.getAttributes().get("roomKey");
        String role = (String) session.getAttributes().get("role");

        LiveRoom room = key == null ? null : rooms.get(key);
        if (room == null) {
            return;
        }

        WebSocketSession target = "STUDENT".equals(role) ? room.teacher : room.student;
        if (isOpen(target)) {
            synchronized (target) {
                target.sendMessage(new TextMessage(message.getPayload()));
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        String key = (String) session.getAttributes().get("roomKey");
        String role = (String) session.getAttributes().get("role");

        if (key == null) {
            return;
        }

        LiveRoom room = rooms.get(key);
        if (room == null) {
            return;
        }

        synchronized (room) {
            if ("STUDENT".equals(role) && room.student == session) {
                room.student = null;
                send(room.teacher, "peer-left", null);
            } else if ("TEACHER".equals(role) && room.teacher == session) {
                room.teacher = null;
                send(room.student, "peer-left", null);
            }

            if (room.student == null && room.teacher == null) {
                rooms.remove(key, room);
            }
        }
    }

    public void notifyCallEnded(Long sessionId, Long participantId, String reason) {
        if (sessionId == null || participantId == null) {
            return;
        }
        String key = roomKey(sessionId, participantId);
        LiveRoom room = rooms.remove(key);
        if (room == null) {
            return;
        }
        synchronized (room) {
            var payload = objectMapper.createObjectNode().put("reason", reason != null ? reason : "ENDED");
            send(room.student, "call-ended", payload);
            send(room.teacher, "call-ended", payload);
            closeIfOpen(room.student);
            closeIfOpen(room.teacher);
        }
    }

    private void send(WebSocketSession session, String type, JsonNode payload) {
        if (!isOpen(session)) {
            return;
        }
        try {
            var node = objectMapper.createObjectNode().put("type", type);
            if (payload != null) {
                node.set("payload", payload);
            }
            synchronized (session) {
                session.sendMessage(new TextMessage(objectMapper.writeValueAsString(node)));
            }
        } catch (IOException ignored) {
        }
    }

    private boolean isOpen(WebSocketSession session) {
        return session != null && session.isOpen();
    }

    private void closeIfOpen(WebSocketSession session) {
        if (isOpen(session)) {
            try {
                session.close(CloseStatus.NORMAL);
            } catch (IOException ignored) {
            }
        }
    }

    private static final class LiveRoom {
        WebSocketSession student;
        WebSocketSession teacher;
    }
}
