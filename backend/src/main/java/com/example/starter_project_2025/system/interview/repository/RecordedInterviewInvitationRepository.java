package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.RecordedInterviewInvitation;
import com.example.starter_project_2025.system.interview.domain.RecordedInterviewStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface RecordedInterviewInvitationRepository extends JpaRepository<RecordedInterviewInvitation, Long> {
    Optional<RecordedInterviewInvitation> findByTokenHash(String tokenHash);
    Optional<RecordedInterviewInvitation> findByTokenHashOrFeedbackTokenHash(String tokenHash, String feedbackTokenHash);
    Optional<RecordedInterviewInvitation> findByIdAndTenantId(Long id, Long tenantId);
    Optional<RecordedInterviewInvitation> findByIdAndTenantIdAndRecipientUser_Id(Long id, Long tenantId, Long userId);
    List<RecordedInterviewInvitation> findAllByRecipientUser_IdOrderByCreatedAtDesc(Long userId);
    List<RecordedInterviewInvitation> findAllByTenantIdOrderByCreatedAtDesc(Long tenantId);
    List<RecordedInterviewInvitation> findAllByStatusAndTokenExpiresAtBefore(
            RecordedInterviewStatus status, Instant now);
    List<RecordedInterviewInvitation> findAllByStatusAndVideoExpiresAtBefore(
            RecordedInterviewStatus status, Instant now);
}
