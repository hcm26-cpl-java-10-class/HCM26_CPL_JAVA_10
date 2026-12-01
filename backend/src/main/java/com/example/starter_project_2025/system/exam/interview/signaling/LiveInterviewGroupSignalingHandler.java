package com.example.starter_project_2025.system.exam.interview.signaling;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
@RequiredArgsConstructor
public class LiveInterviewGroupSignalingHandler extends TextWebSocketHandler {

    private static final int MAX_MESSAGE_CHARS = 64 * 1024;
    private static final Set<String> ALLOWED_TYPES = Set.of(
            "offer",
            "answer",
            "ice",
            "media-state",
            "call-ended"
    );

    private final ObjectMapper objectMapper;

    private final ConcurrentHashMap<Long, ConcurrentHashMap<String, PeerEntry>> rooms =
            new ConcurrentHashMap<>();

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        var ticket = (LiveInterviewGroupSignalingTicketService.GroupSignalingTicket)
                session.getAttributes().get(LiveInterviewGroupWebSocketHandshakeInterceptor.TICKET_ATTRIBUTE);

        if (ticket == null) {
            session.close(CloseStatus.NOT_ACCEPTABLE);
            return;
        }

        Long sessionId = ticket.sessionId();
        String peerKey = ticket.peerKey();

        session.getAttributes().put("sessionId", sessionId);
        session.getAttributes().put("peerKey", peerKey);

        ConcurrentHashMap<String, PeerEntry> room =
                rooms.computeIfAbsent(sessionId, ignored -> new ConcurrentHashMap<>());

        PeerEntry newEntry = new PeerEntry(session, ticket);

        synchronized (room) {
            PeerEntry previous = room.put(peerKey, newEntry);
            if (previous != null && previous.session != session) {
                closeIfOpen(previous.session);
            }

            // Send existing peers list to the newly joined peer.
            ArrayNode peersArray = objectMapper.createArrayNode();
            for (PeerEntry existing : room.values()) {
                if (!Objects.equals(existing.ticket.peerKey(), peerKey) && isOpen(existing.session)) {
                    peersArray.add(peerNode(existing.ticket));
                }
            }
            ObjectNode selfNode = objectMapper.createObjectNode()
                    .put("type", "room-peers")
                    .put("selfPeerKey", peerKey);
            selfNode.set("payload", peersArray);
            sendJson(session, selfNode);

            // Notify existing peers that this peer joined.
            ObjectNode joinedEvent = objectMapper.createObjectNode()
                    .put("type", "peer-joined")
                    .put("from", peerKey);
            joinedEvent.set("payload", peerNode(ticket));
            for (PeerEntry existing : room.values()) {
                if (!Objects.equals(existing.ticket.peerKey(), peerKey)) {
                    sendJson(existing.session, joinedEvent);
                }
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

        Long sessionId = (Long) session.getAttributes().get("sessionId");
        String fromPeerKey = (String) session.getAttributes().get("peerKey");
        if (sessionId == null || fromPeerKey == null) {
            return;
        }

        ConcurrentHashMap<String, PeerEntry> room = rooms.get(sessionId);
        if (room == null) {
            return;
        }

        ObjectNode forward = objectMapper.createObjectNode()
                .put("type", type)
                .put("from", fromPeerKey);
        if (json.has("payload")) {
            forward.set("payload", json.get("payload"));
        }

        String targetPeerKey = json.hasNonNull("to") ? json.get("to").asText() : null;
        if (targetPeerKey != null && !targetPeerKey.isBlank()) {
            PeerEntry target = room.get(targetPeerKey);
            if (target != null) {
                sendJson(target.session, forward);
            }
            return;
        }

        for (PeerEntry entry : room.values()) {
            if (!Objects.equals(entry.ticket.peerKey(), fromPeerKey)) {
                sendJson(entry.session, forward);
            }
        }
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        Long sessionId = (Long) session.getAttributes().get("sessionId");
        String peerKey = (String) session.getAttributes().get("peerKey");
        if (sessionId == null || peerKey == null) {
            return;
        }

        ConcurrentHashMap<String, PeerEntry> room = rooms.get(sessionId);
        if (room == null) {
            return;
        }

        synchronized (room) {
            PeerEntry current = room.get(peerKey);
            if (current == null || current.session != session) {
                return;
            }
            room.remove(peerKey);

            ObjectNode leftEvent = objectMapper.createObjectNode()
                    .put("type", "peer-left")
                    .put("from", peerKey);
            leftEvent.set("payload", objectMapper.createObjectNode().put("peerKey", peerKey));
            for (PeerEntry remaining : room.values()) {
                sendJson(remaining.session, leftEvent);
            }

            if (room.isEmpty()) {
                rooms.remove(sessionId, room);
            }
        }
    }

    public void notifyParticipantCallEnded(Long sessionId, Long participantId, String reason) {
        if (sessionId == null || participantId == null) {
            return;
        }
        ConcurrentHashMap<String, PeerEntry> room = rooms.get(sessionId);
        if (room == null) {
            return;
        }
        String peerKey = "STUDENT:" + participantId;
        PeerEntry entry = room.remove(peerKey);
        if (entry != null) {
            ObjectNode ended = objectMapper.createObjectNode().put("type", "call-ended");
            ended.set("payload", objectMapper.createObjectNode().put("reason", reason != null ? reason : "ENDED"));
            sendJson(entry.session, ended);
            closeIfOpen(entry.session);
        }
    }

    public void notifySessionEnded(Long sessionId, String reason) {
        if (sessionId == null) {
            return;
        }
        ConcurrentHashMap<String, PeerEntry> room = rooms.remove(sessionId);
        if (room == null) {
            return;
        }
        ObjectNode ended = objectMapper.createObjectNode().put("type", "call-ended");
        ended.set("payload", objectMapper.createObjectNode().put("reason", reason != null ? reason : "SESSION_ENDED"));
        for (PeerEntry entry : room.values()) {
            sendJson(entry.session, ended);
            closeIfOpen(entry.session);
        }
    }

    private ObjectNode peerNode(LiveInterviewGroupSignalingTicketService.GroupSignalingTicket t) {
        ObjectNode node = objectMapper.createObjectNode()
                .put("peerKey", t.peerKey())
                .put("role", t.role())
                .put("userId", t.userId())
                .put("displayName", t.displayName() != null ? t.displayName() : "");
        if (t.participantId() != null) {
            node.put("participantId", t.participantId());
        }
        return node;
    }

    private void sendJson(WebSocketSession session, ObjectNode node) {
        if (!isOpen(session)) {
            return;
        }
        try {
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

    private record PeerEntry(
            WebSocketSession session,
            LiveInterviewGroupSignalingTicketService.GroupSignalingTicket ticket
    ) {
    }
}
