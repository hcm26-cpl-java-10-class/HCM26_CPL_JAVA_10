package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Standalone live interview session owned by a teacher/admin, independent of Exam and ExamAttempt.
 */
@Entity
@Table(
        name = "interview_session",
        indexes = {
                @Index(name = "idx_interview_session_owner", columnList = "owner_id"),
                @Index(name = "idx_interview_session_status", columnList = "status")
        }
)
@Getter
@Setter
@NoArgsConstructor
public class InterviewSession extends BaseEntity {

    @Column(nullable = false, length = 200)
    private String title;

    @Column(length = 2000)
    private String description;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @Column(name = "room_code", nullable = false, unique = true, length = 16)
    private String roomCode;

    @Column(name = "scheduled_start")
    private LocalDateTime scheduledStart;

    @Column(name = "scheduled_end")
    private LocalDateTime scheduledEnd;

    @Column(name = "duration_minutes")
    private Integer durationMinutes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private InterviewSessionStatus status = InterviewSessionStatus.WAITING;

    @Column(name = "allow_question_navigation", nullable = false)
    private Boolean allowQuestionNavigation = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "room_mode", length = 20)
    private InterviewRoomMode roomMode = InterviewRoomMode.ONE_TO_ONE;

    @Column(name = "active_question_id")
    private Long activeQuestionId;

    @Column(name = "pushed_question_ids", length = 2000)
    private String pushedQuestionIds;

    @Column(name = "archived")
    private Boolean archived = false;

    public boolean isArchivedFlag() {
        return Boolean.TRUE.equals(archived);
    }

    public InterviewRoomMode getEffectiveRoomMode() {
        return roomMode != null ? roomMode : InterviewRoomMode.ONE_TO_ONE;
    }

    public List<Long> getEffectivePushedQuestionIds() {
        Set<Long> parsed = new LinkedHashSet<>();
        if (pushedQuestionIds != null && !pushedQuestionIds.isBlank()) {
            for (String token : pushedQuestionIds.split(",")) {
                String trimmed = token.trim();
                if (!trimmed.isEmpty()) {
                    try {
                        parsed.add(Long.parseLong(trimmed));
                    } catch (NumberFormatException ignored) {
                        // Ignore malformed tokens safely
                    }
                }
            }
        }
        if (parsed.isEmpty() && activeQuestionId != null) {
            parsed.add(activeQuestionId);
        }
        return new ArrayList<>(parsed);
    }

    public void setEffectivePushedQuestionIds(Collection<Long> ids) {
        Set<Long> clean = new LinkedHashSet<>();
        if (ids != null) {
            for (Long id : ids) {
                if (id != null && id > 0) {
                    clean.add(id);
                }
            }
        }
        if (clean.isEmpty()) {
            this.pushedQuestionIds = null;
            this.activeQuestionId = null;
            return;
        }
        this.pushedQuestionIds = clean.stream()
                .map(String::valueOf)
                .collect(Collectors.joining(","));
        Long last = null;
        for (Long id : clean) {
            last = id;
        }
        this.activeQuestionId = last;
    }
}
