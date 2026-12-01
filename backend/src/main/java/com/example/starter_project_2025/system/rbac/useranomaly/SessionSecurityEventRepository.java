package com.example.starter_project_2025.system.rbac.useranomaly;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;

@Repository
public interface SessionSecurityEventRepository extends JpaRepository<SessionSecurityEvent, Long> {

    @Query("""
            select event from SessionSecurityEvent event
            where (:eventType is null or event.type = :eventType)
              and (:severity is null or event.severity = :severity)
              and (:userId is null or event.userId = :userId)
              and (:reviewed is null or event.reviewed = :reviewed)
            """)
    Page<SessionSecurityEvent> search(
            @Param("eventType") SessionSecurityEventType eventType,
            @Param("severity") SessionSecuritySeverity severity,
            @Param("userId") Long userId,
            @Param("reviewed") Boolean reviewed,
            Pageable pageable
    );

    @Query("""
            select event from SessionSecurityEvent event
            where event.userId = :userId
              and event.reviewed = false
              and event.createdAt >= :cutoff
              and not exists (
                  select device.id from KnownDevice device
                  where device.userId = :userId
                    and device.deviceId = event.deviceId
                    and device.trusted = true
              )
            order by event.createdAt desc
            """)
    Page<SessionSecurityEvent> findVisiblePendingForUser(
            @Param("userId") Long userId,
            @Param("cutoff") Instant cutoff,
            Pageable pageable);

    java.util.Optional<SessionSecurityEvent> findFirstBySessionIdAndTypeAndCreatedAtAfterOrderByCreatedAtDesc(
            String sessionId,
            SessionSecurityEventType type,
            Instant cutoff
    );
}
