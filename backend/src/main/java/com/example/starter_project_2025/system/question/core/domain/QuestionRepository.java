package com.example.starter_project_2025.system.question.core.domain;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface QuestionRepository extends BaseCrudRepository<Question, Long> {

    List<Question> findByExamIdAndSource(Long examId, String source);

    List<Question> findByExamId(Long examId);

    void deleteByExamIdAndSource(Long examId, String source);

    /** Active question-bank questions of one type: not exam-specific, not an exam copy, not AI-generated for an exam. */
    @Query("""
            select q from Question q
            where q.type = :type
              and q.isActive = true
              and q.examId is null
              and q.sourceQuestionId is null
              and (q.source is null or q.source <> 'AI_GENERATED')
              and (q.isAiGenerated is null or q.isAiGenerated = false)
            """)
    List<Question> findBankCandidates(@Param("type") QuestionType type);
}
