package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewAvailabilitySlot;
import com.example.starter_project_2025.system.interview.domain.InterviewAvailabilityStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface InterviewAvailabilitySlotRepository extends JpaRepository<InterviewAvailabilitySlot, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select slot from InterviewAvailabilitySlot slot
            where slot.id = :id and slot.tenantId = :tenantId
            """)
    Optional<InterviewAvailabilitySlot> findForUpdate(
            @Param("id") Long id,
            @Param("tenantId") Long tenantId);

    List<InterviewAvailabilitySlot> findAllByTenantIdAndStatusAndStartsAtAfterOrderByStartsAtAsc(
            Long tenantId,
            InterviewAvailabilityStatus status,
            Instant startsAt);

    List<InterviewAvailabilitySlot> findAllByTenantIdOrderByStartsAtAsc(Long tenantId);

    List<InterviewAvailabilitySlot> findAllByTenantIdAndInterviewer_IdOrderByStartsAtAsc(
            Long tenantId,
            Long interviewerId);

    List<InterviewAvailabilitySlot> findAllByTenantIdAndInterviewer_IdAndStartsAtBetweenAndStatusIn(
            Long tenantId,
            Long interviewerId,
            Instant from,
            Instant until,
            Collection<InterviewAvailabilityStatus> statuses);
}
