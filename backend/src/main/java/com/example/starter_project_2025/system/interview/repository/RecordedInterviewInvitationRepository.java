package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.RecordedInterviewInvitation;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewAnalysisStatus;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface RecordedInterviewInvitationRepository extends JpaRepository<RecordedInterviewInvitation, Long> {
    Optional<RecordedInterviewInvitation> findByTokenHash(String tokenHash);
    Optional<RecordedInterviewInvitation> findByTokenHashOrFeedbackTokenHash(String tokenHash, String feedbackTokenHash);
    Optional<RecordedInterviewInvitation> findByIdAndTenantId(Long id, Long tenantId);
    Optional<RecordedInterviewInvitation> findByIdAndTenantIdAndRecipientUser_IdAndIsActiveTrue(
            Long id, Long tenantId, Long userId);
    List<RecordedInterviewInvitation> findAllByRecipientUser_IdOrderByCreatedAtDesc(Long userId);
    List<RecordedInterviewInvitation> findAllByTenantIdOrderByCreatedAtDesc(Long tenantId);
    @EntityGraph(attributePaths = {"assignedReviewer", "invitedBy"})
    List<RecordedInterviewInvitation> findAllByTenantIdAndIsActiveOrderByCreatedAtDesc(
            Long tenantId, Boolean isActive);
    @EntityGraph(attributePaths = {"assignedReviewer", "invitedBy"})
    List<RecordedInterviewInvitation> findAllByRecipientUser_IdAndIsActiveTrueOrderByCreatedAtDesc(Long userId);
    List<RecordedInterviewInvitation> findAllByStatusAndTokenExpiresAtBefore(
            RecordedInterviewStatus status, Instant now);
    List<RecordedInterviewInvitation> findAllByStatusAndVideoExpiresAtBefore(
            RecordedInterviewStatus status, Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select invitation from RecordedInterviewInvitation invitation
            where invitation.status = :submitted
              and invitation.isActive = true
              and invitation.aiProcessingConsentAt is not null
              and (
                  invitation.aiAnalysisStatus = :queued
                  or (invitation.aiAnalysisStatus = :retryWait
                      and invitation.aiAnalysisNextAttemptAt <= :now)
                  or (invitation.aiAnalysisStatus = :processing
                      and invitation.aiAnalysisLeaseExpiresAt <= :now)
              )
            order by invitation.createdAt asc
            """)
    List<RecordedInterviewInvitation> findNextAnalysisJobs(
            @Param("submitted") RecordedInterviewStatus submitted,
            @Param("queued") RecordedInterviewAnalysisStatus queued,
            @Param("retryWait") RecordedInterviewAnalysisStatus retryWait,
            @Param("processing") RecordedInterviewAnalysisStatus processing,
            @Param("now") Instant now,
            Pageable pageable);
}
