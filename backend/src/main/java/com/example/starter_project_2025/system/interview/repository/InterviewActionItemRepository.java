package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewActionItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewActionItemRepository extends JpaRepository<InterviewActionItem, Long> {

    List<InterviewActionItem> findAllByScorecard_IdOrderByCreatedAtAsc(Long scorecardId);

    Optional<InterviewActionItem> findByIdAndScorecard_Interview_TenantId(Long id, Long tenantId);
}
