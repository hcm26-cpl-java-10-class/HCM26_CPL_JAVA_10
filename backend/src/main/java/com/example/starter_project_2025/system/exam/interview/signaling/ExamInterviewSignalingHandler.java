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
public class ExamInterviewSignalingHandler extends TextWebSocketHandler {

    private static final int MAX_MESSAGE_CHARS = 64 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of(
            "offer",
            "answer",
            "ice",
            "media-state",
            "interview-question",
            "interview-question-clear"
    );

    private final ObjectMapper objectMapper;

    private final ConcurrentHashMap<Long, InterviewRoom> rooms = new ConcurrentHashMap<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        var ticket = (ExamInterviewSignalingTicketService.InterviewSignalingTicket)
                session.getAttributes().get(ExamInterviewWebSocketHandshakeInterceptor.TICKET_ATTRIBUTE);

        if (ticket == null) {
            session.close(CloseStatus.NOT_ACCEPTABLE);
            return;
        }

        session.getAttributes().put("attemptId", ticket.attemptId());
        session.getAttributes().put("role", ticket.role());

        InterviewRoom room = rooms.computeIfAbsent(ticket.attemptId(), ignored -> new InterviewRoom());

        synchronized (room) {
            if ("STUDENT".equals(ticket.role())) {
                closeIfOpen(room.student);
                room.student = session;
            } else {
                closeIfOpen(room.interviewer);
                room.interviewer = session;
            }

            if (isOpen(room.student) && isOpen(room.interviewer)) {
                send(room.interviewer, "peer-joined", null);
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

        Long attemptId = (Long) session.getAttributes().get("attemptId");
        String role = (String) session.getAttributes().get("role");

        // Only interviewer may push or clear live interview questions.
        if (("interview-question".equals(type) || "interview-question-clear".equals(type))
                && !"INTERVIEWER".equals(role)) {
            return;
        }

        InterviewRoom room = attemptId == null ? null : rooms.get(attemptId);
        if (room == null) {
            return;
        }

        WebSocketSession target = "STUDENT".equals(role) ? room.interviewer : room.student;
        if (isOpen(target)) {
            synchronized (target) {
                target.sendMessage(new TextMessage(message.getPayload()));
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        Long attemptId = (Long) session.getAttributes().get("attemptId");
        String role = (String) session.getAttributes().get("role");

        if (attemptId == null) {
            return;
        }

        InterviewRoom room = rooms.get(attemptId);
        if (room == null) {
            return;
        }

        synchronized (room) {
            if ("STUDENT".equals(role) && room.student == session) {
                room.student = null;
                send(room.interviewer, "peer-left", null);
            } else if ("INTERVIEWER".equals(role) && room.interviewer == session) {
                room.interviewer = null;
                send(room.student, "peer-left", null);
            }

            if (room.student == null && room.interviewer == null) {
                rooms.remove(attemptId, room);
            }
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

    private static final class InterviewRoom {
        WebSocketSession student;
        WebSocketSession interviewer;
    }
}
