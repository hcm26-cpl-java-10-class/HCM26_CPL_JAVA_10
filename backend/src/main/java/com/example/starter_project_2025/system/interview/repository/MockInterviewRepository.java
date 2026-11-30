package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewSessionStatus;
import com.example.starter_project_2025.system.interview.domain.MockInterview;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface MockInterviewRepository extends JpaRepository<MockInterview, Long> {
    Optional<MockInterview> findByIdAndTenantId(Long id, Long tenantId);

    List<MockInterview> findAllByTenantIdOrderByStartsAtDesc(Long tenantId);

    List<MockInterview> findAllByTenantIdAndInterviewer_IdOrderByStartsAtDesc(Long tenantId, Long interviewerId);

    List<MockInterview> findAllByTenantIdAndStudent_IdOrderByStartsAtAsc(Long tenantId, Long studentId);

    boolean existsByInterviewType_IdAndStatusNot(Long interviewTypeId, InterviewSessionStatus status);

    List<MockInterview> findAllByStatusAndStartsAtBetweenOrderByStartsAtAsc(
            InterviewSessionStatus status,
            Instant start,
            Instant end);

    @Query("""
            select interview from MockInterview interview
            where interview.tenantId = :tenantId
              and interview.status <> :cancelled
              and interview.startsAt >= :from
              and interview.startsAt <= :until
              and (interview.student.id = :studentId or interview.interviewer.id = :interviewerId)
            order by interview.startsAt asc
            """)
    List<MockInterview> findPotentialScheduleConflicts(
            @Param("tenantId") Long tenantId,
            @Param("studentId") Long studentId,
            @Param("interviewerId") Long interviewerId,
            @Param("from") Instant from,
            @Param("until") Instant until,
            @Param("cancelled") InterviewSessionStatus cancelled);
}
