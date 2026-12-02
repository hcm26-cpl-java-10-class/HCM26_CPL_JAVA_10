package com.example.starter_project_2025.system.auth.twofactor;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface TwoFactorAttemptRepository extends JpaRepository<TwoFactorAttempt, Long> {

    Optional<TwoFactorAttempt> findByUserIdAndClientIpHash(Long userId, String clientIpHash);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select attempt from TwoFactorAttempt attempt
            where attempt.userId = :userId and attempt.clientIpHash = :clientIpHash
            """)
    Optional<TwoFactorAttempt> findByUserIdAndClientIpHashForUpdate(
            @Param("userId") Long userId,
            @Param("clientIpHash") String clientIpHash
    );

    void deleteByUserIdAndClientIpHash(Long userId, String clientIpHash);

    @Modifying
    @Query("delete from TwoFactorAttempt attempt where attempt.windowStartedAt < :cutoff")
    int deleteExpiredBefore(@Param("cutoff") Instant cutoff);
}
