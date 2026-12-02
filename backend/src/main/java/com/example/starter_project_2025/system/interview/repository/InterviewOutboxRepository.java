package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewOutboxEvent;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InterviewOutboxRepository extends JpaRepository<InterviewOutboxEvent, Long> {
    boolean existsByEventKey(String eventKey);

    List<InterviewOutboxEvent> findTop25ByDeliveredAtIsNullOrderByIdAsc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select event from InterviewOutboxEvent event where event.id = :id")
    Optional<InterviewOutboxEvent> findForDelivery(@Param("id") Long id);
}
