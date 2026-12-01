package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InterviewParticipantRepository extends BaseCrudRepository<InterviewParticipant, Long> {

    List<InterviewParticipant> findAllBySession_IdAndIsActiveTrueOrderByQueueOrderAscIdAsc(Long sessionId);

    Optional<InterviewParticipant> findBySession_IdAndStudent_IdAndIsActiveTrue(Long sessionId, Long studentId);

    List<InterviewParticipant> findAllByStudent_IdAndIsActiveTrueOrderByCreatedAtDesc(Long studentId);

    Optional<InterviewParticipant> findByIdAndSession_IdAndIsActiveTrue(Long id, Long sessionId);

    long countBySession_IdAndIsActiveTrue(Long sessionId);

    @Query("SELECT COALESCE(MAX(p.queueOrder), 0) FROM InterviewParticipant p WHERE p.session.id = :sessionId AND p.isActive = true")
    int findMaxQueueOrderBySessionId(@Param("sessionId") Long sessionId);
}
