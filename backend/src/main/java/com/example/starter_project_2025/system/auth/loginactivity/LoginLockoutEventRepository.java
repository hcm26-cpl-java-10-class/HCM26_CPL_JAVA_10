package com.example.starter_project_2025.system.auth.loginactivity;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface LoginLockoutEventRepository extends JpaRepository<LoginLockoutEvent, Long> {

    long countByLockedAtAfter(Instant cutoff);

    long countByUserIdAndLockedAtAfter(Long userId, Instant cutoff);

    @Query("""
            select event.userId, count(event.id)
            from LoginLockoutEvent event
            where event.lockedAt > :cutoff
            group by event.userId
            """)
    List<Object[]> countByUserSince(@Param("cutoff") Instant cutoff);

    long deleteByLockedAtBefore(Instant cutoff);
}
