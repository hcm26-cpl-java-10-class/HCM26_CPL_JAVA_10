package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewSessionRepository extends BaseCrudRepository<InterviewSession, Long> {

    Optional<InterviewSession> findByIdAndIsActiveTrue(Long id);

    Optional<InterviewSession> findByRoomCodeIgnoreCaseAndIsActiveTrue(String roomCode);

    boolean existsByRoomCodeIgnoreCase(String roomCode);

    List<InterviewSession> findAllByOwner_IdAndIsActiveTrueOrderByCreatedAtDesc(Long ownerId);

    List<InterviewSession> findAllByIsActiveTrueOrderByCreatedAtDesc();
}
