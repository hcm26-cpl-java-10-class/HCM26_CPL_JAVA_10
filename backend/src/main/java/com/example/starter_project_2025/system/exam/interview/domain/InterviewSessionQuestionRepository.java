package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewSessionQuestionRepository extends BaseCrudRepository<InterviewSessionQuestion, Long> {

    List<InterviewSessionQuestion> findAllBySession_IdAndIsActiveTrueOrderByDisplayOrderAscIdAsc(Long sessionId);

    Optional<InterviewSessionQuestion> findByIdAndSession_IdAndIsActiveTrue(Long id, Long sessionId);

    long countBySession_IdAndIsActiveTrue(Long sessionId);

    boolean existsBySession_IdAndSourceQuestionIdAndIsActiveTrue(Long sessionId, Long sourceQuestionId);
}
