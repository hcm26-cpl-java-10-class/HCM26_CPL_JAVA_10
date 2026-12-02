package com.example.starter_project_2025.system.auth.loginactivity;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface LoginActivityEventRepository extends JpaRepository<LoginActivityEvent, Long> {

    @Query("""
            select new com.example.starter_project_2025.system.auth.loginactivity.LoginActivityAggregate(
                event.userId,
                sum(case when event.outcome = :failure and event.occurredAt >= :fifteenMinutesAgo then 1 else 0 end),
                sum(case when event.outcome = :failure and event.occurredAt >= :oneDayAgo then 1 else 0 end),
                sum(case when event.outcome = :failure and event.occurredAt >= :sevenDaysAgo then 1 else 0 end),
                sum(case when event.outcome = :success and event.occurredAt >= :oneDayAgo then 1 else 0 end),
                count(event.id),
                max(event.occurredAt)
            )
            from LoginActivityEvent event
            where event.occurredAt >= :thirtyDaysAgo
            group by event.userId
            """)
    List<LoginActivityAggregate> aggregateSince(
            @Param("failure") LoginActivityOutcome failure,
            @Param("success") LoginActivityOutcome success,
            @Param("fifteenMinutesAgo") Instant fifteenMinutesAgo,
            @Param("oneDayAgo") Instant oneDayAgo,
            @Param("sevenDaysAgo") Instant sevenDaysAgo,
            @Param("thirtyDaysAgo") Instant thirtyDaysAgo
    );

    Page<LoginActivityEvent> findByUserIdAndOccurredAtAfterOrderByOccurredAtDesc(
            Long userId,
            Instant cutoff,
            Pageable pageable
    );

    long countByUserIdAndOutcomeAndOccurredAtGreaterThanEqual(
            Long userId,
            LoginActivityOutcome outcome,
            Instant cutoff
    );

    long countByUserIdAndOutcomeAndOccurredAtAfter(
            Long userId,
            LoginActivityOutcome outcome,
            Instant cutoff
    );

    List<LoginActivityEvent> findByOccurredAtGreaterThanEqualOrderByOccurredAtAscIdAsc(Instant cutoff);

    java.util.Optional<LoginActivityEvent> findFirstByUserIdOrderByOccurredAtDesc(Long userId);

    long deleteByOccurredAtBefore(Instant cutoff);
}
