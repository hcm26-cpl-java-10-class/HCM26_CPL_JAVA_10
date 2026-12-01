package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewAnswerEvaluationRepository extends BaseCrudRepository<InterviewAnswerEvaluation, Long> {

    List<InterviewAnswerEvaluation> findAllByParticipant_IdAndIsActiveTrueOrderByIdAsc(Long participantId);

    Optional<InterviewAnswerEvaluation> findByParticipant_IdAndQuestion_IdAndIsActiveTrue(
            Long participantId,
            Long questionId
    );

    List<InterviewAnswerEvaluation> findAllByQuestion_IdAndIsActiveTrue(Long questionId);
}
