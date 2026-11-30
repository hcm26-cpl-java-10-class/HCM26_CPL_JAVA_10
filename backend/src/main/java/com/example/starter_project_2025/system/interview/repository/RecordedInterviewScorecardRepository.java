package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.RecordedInterviewScorecard;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.Collection;
import java.util.List;

public interface RecordedInterviewScorecardRepository extends JpaRepository<RecordedInterviewScorecard, Long> {
    Optional<RecordedInterviewScorecard> findByInvitation_Id(Long invitationId);
    List<RecordedInterviewScorecard> findAllByInvitation_IdIn(Collection<Long> invitationIds);
}
