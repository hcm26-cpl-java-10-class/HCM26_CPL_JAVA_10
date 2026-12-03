package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewInvitationRepository extends BaseCrudRepository<InterviewInvitation, Long> {

    List<InterviewInvitation> findAllBySession_IdAndIsActiveTrueOrderByCreatedAtDesc(Long sessionId);

    Optional<InterviewInvitation> findBySession_IdAndStudent_IdAndIsActiveTrue(Long sessionId, Long studentId);

    List<InterviewInvitation> findAllByStudent_IdAndIsActiveTrueOrderByCreatedAtDesc(Long studentId);

    boolean existsBySession_IdAndStudent_IdAndIsActiveTrue(Long sessionId, Long studentId);

    long countBySession_IdAndIsActiveTrue(Long sessionId);
}
