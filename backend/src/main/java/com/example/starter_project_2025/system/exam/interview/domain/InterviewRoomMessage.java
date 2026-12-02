package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

/**
 * In-room chat / comment message exchanged between host and participants during a live interview session.
 */
@Entity
@Table(
        name = "interview_room_messages",
        indexes = {
                @Index(name = "idx_interview_room_msg_session_sent", columnList = "session_id, sent_at")
        }
)
@Getter
@Setter
@NoArgsConstructor
public class InterviewRoomMessage extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private InterviewSession session;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sender_id", nullable = false)
    private User sender;

    @Column(name = "sender_role", nullable = false, length = 20)
    private String senderRole = "PARTICIPANT";

    @Column(name = "message_text", nullable = false, length = 2000)
    private String messageText;

    @Column(name = "sent_at", nullable = false)
    private Instant sentAt = Instant.now();
}
