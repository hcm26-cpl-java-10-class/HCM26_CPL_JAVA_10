package com.example.starter_project_2025.system.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseEntity;
import com.example.starter_project_2025.system.rbac.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.SuperBuilder;

import java.time.Instant;

@Entity
@Table(name = "recorded_interview_invitations", indexes = {
        @Index(name = "ix_recorded_interview_tenant_status", columnList = "tenant_id, status"),
        @Index(name = "ix_recorded_interview_video_expiry", columnList = "video_expires_at"),
        @Index(name = "ix_recorded_interview_ai_queue",
                columnList = "status, ai_analysis_status, ai_analysis_next_attempt_at")
})
@Getter
@Setter
@SuperBuilder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class RecordedInterviewInvitation extends BaseEntity {

    @Column(name = "tenant_id", nullable = false)
    Long tenantId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "interview_type_id", nullable = false)
    InterviewType interviewType;

    @Column(name = "interview_type_name_snapshot", nullable = false, length = 120)
    String interviewTypeNameSnapshot;

    @jakarta.persistence.Lob
    @Column(name = "questions_snapshot", nullable = false)
    String questionsSnapshot;

    @jakarta.persistence.Lob
    @Column(name = "rubric_snapshot")
    String rubricSnapshot;

    @jakarta.persistence.Lob
    @Column(name = "transcript_snapshot")
    String transcriptSnapshot;

    @jakarta.persistence.Lob
    @Column(name = "ai_suggestions_snapshot")
    String aiSuggestionsSnapshot;

    @Column(name = "ai_model_snapshot", length = 120)
    String aiModelSnapshot;

    @Column(name = "ai_analyzed_at")
    Instant aiAnalyzedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "recipient_user_id")
    User recipientUser;

    @Column(name = "recipient_name", nullable = false, length = 160)
    String recipientName;

    @Column(name = "recipient_email", nullable = false, length = 254)
    String recipientEmail;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invited_by_user_id", nullable = false)
    User invitedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assigned_reviewer_user_id")
    User assignedReviewer;

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    String tokenHash;

    @Column(name = "feedback_token_hash", unique = true, length = 64)
    String feedbackTokenHash;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    RecordedInterviewStatus status;

    @Column(name = "token_expires_at", nullable = false)
    Instant tokenExpiresAt;

    @Column(name = "starts_at")
    Instant startsAt;

    @Column(name = "duration_minutes")
    Integer durationMinutes;

    @Column(name = "violation_limit", nullable = false, columnDefinition = "integer default 5")
    @lombok.Builder.Default
    Integer violationLimit = 5;

    @Column(name = "question_scoring_enabled", nullable = false, columnDefinition = "boolean default false")
    @lombok.Builder.Default
    Boolean questionScoringEnabled = false;

    @Column(name = "interview_started_at")
    Instant interviewStartedAt;

    @jakarta.persistence.Lob
    @Column(name = "answers_json")
    String answersJson;

    @jakarta.persistence.Lob
    @Column(name = "violation_events_json")
    String violationEventsJson;

    @Column(name = "failure_reason", length = 500)
    String failureReason;

    @Column(name = "camera_consent_at")
    Instant cameraConsentAt;

    @Column(name = "ai_processing_consent_at")
    Instant aiProcessingConsentAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "ai_analysis_status", nullable = false, length = 20,
            columnDefinition = "varchar(20) default 'NOT_REQUESTED'")
    @lombok.Builder.Default
    RecordedInterviewAnalysisStatus aiAnalysisStatus = RecordedInterviewAnalysisStatus.NOT_REQUESTED;

    @Column(name = "ai_analysis_attempts", nullable = false, columnDefinition = "integer default 0")
    @lombok.Builder.Default
    Integer aiAnalysisAttempts = 0;

    @Column(name = "ai_analysis_next_attempt_at")
    Instant aiAnalysisNextAttemptAt;

    @Column(name = "ai_analysis_lease_expires_at")
    Instant aiAnalysisLeaseExpiresAt;

    @Column(name = "ai_analysis_error", length = 500)
    String aiAnalysisError;

    @Column(name = "focus_violation_count", nullable = false, columnDefinition = "integer default 0")
    @lombok.Builder.Default
    Integer focusViolationCount = 0;

    @Column(name = "recording_file_name", length = 80)
    String recordingFileName;

    @Column(name = "recording_mime_type", length = 100)
    String recordingMimeType;

    @Column(name = "recording_size_bytes")
    Long recordingSizeBytes;

    @Column(name = "uploaded_chunks", nullable = false)
    Integer uploadedChunks;

    @Column(name = "submitted_at")
    Instant submittedAt;

    @Column(name = "video_expires_at")
    Instant videoExpiresAt;

    @Version
    Long version;
}
