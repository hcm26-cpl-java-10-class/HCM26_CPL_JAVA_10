package com.example.starter_project_2025.system.exam.interview.domain;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;

import java.util.List;
import java.util.Optional;

public interface ExamInterviewQuestionRepository extends BaseCrudRepository<ExamInterviewQuestion, Long> {

    List<ExamInterviewQuestion> findAllByExam_IdAndAttempt_IdAndIsActiveTrueOrderByAskedOrderAscIdAsc(
            Long examId,
            Long attemptId
    );

    Optional<ExamInterviewQuestion> findByIdAndExam_IdAndAttempt_IdAndIsActiveTrue(
            Long id,
            Long examId,
            Long attemptId
    );

    long countByExam_IdAndAttempt_IdAndIsActiveTrue(Long examId, Long attemptId);
}
