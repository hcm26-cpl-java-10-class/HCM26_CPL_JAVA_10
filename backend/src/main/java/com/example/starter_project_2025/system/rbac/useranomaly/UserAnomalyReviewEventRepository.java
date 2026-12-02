package com.example.starter_project_2025.system.rbac.useranomaly;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.time.Instant;

@Repository
public interface UserAnomalyReviewEventRepository extends JpaRepository<UserAnomalyReviewEvent, Long> {

    List<UserAnomalyReviewEvent> findByUserIdInOrderByReviewedAtDesc(Collection<Long> userIds);

    java.util.Optional<UserAnomalyReviewEvent> findFirstByUserIdOrderByReviewedAtDesc(Long userId);

    @Query("""
            select event.reviewOutcome, count(event.id)
            from UserAnomalyReviewEvent event
            where event.reviewedAt >= :cutoff
            group by event.reviewOutcome
            """)
    List<Object[]> countByOutcomeSince(@Param("cutoff") Instant cutoff);
}
