package com.example.starter_project_2025.system.exam.grading.pending;

import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttempt;
import com.example.starter_project_2025.system.exam.attempt.domain.ExamAttemptStatus;
import com.example.starter_project_2025.system.question.core.domain.QuestionType;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

import java.util.Collection;

/** Count of attempts waiting for grading (kept separate so existing repositories stay untouched). */
public interface PendingGradingRepository extends Repository<ExamAttempt, Long> {

    /**
     * Attempts that are submitted, still not graded and contain at least one essay / coding question.
     * Admin sees all exams; a teacher only sees exams they created or whose course they teach.
     */
    @Query("""
            select count(a) from ExamAttempt a
            join a.exam e
            left join e.course c
            left join c.instructorUser instructor
            where a.status in :statuses
              and exists (select 1 from ExamAttemptQuestion q
                          where q.attempt = a and q.type in :types)
              and (:isAdmin = true or e.createdBy = :userId or instructor.id = :userId)
            """)
    long countWaiting(
            @Param("statuses") Collection<ExamAttemptStatus> statuses,
            @Param("types") Collection<QuestionType> types,
            @Param("isAdmin") boolean isAdmin,
            @Param("userId") Long userId
    );
}
