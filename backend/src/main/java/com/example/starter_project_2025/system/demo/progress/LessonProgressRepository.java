package com.example.starter_project_2025.system.demo.progress;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface LessonProgressRepository extends BaseCrudRepository<LessonProgress, Long> {

    List<LessonProgress> findAllByEnrollment_Id(Long enrollmentId);

    Optional<LessonProgress> findByEnrollment_IdAndLesson_Id(Long enrollmentId, Long lessonId);

    @Query("""
            select p.completedAt from LessonProgress p
            where p.enrollment.user.id = :userId
              and (:courseId is null or p.enrollment.course.id = :courseId)
              and p.completed = true and p.completedAt is not null
              and p.completedAt >= :from and p.completedAt < :to
            order by p.completedAt
            """)
    List<LocalDateTime> findCompletionTimes(@Param("userId") Long userId, @Param("courseId") Long courseId,
                                             @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("""
            select p.enrollment.id, p.enrollment.course.id, p.enrollment.course.name,
                   p.lesson.title, p.completedAt
            from LessonProgress p
            where p.enrollment.user.id = :userId
              and p.completed = true
              and p.completedAt is not null
              and p.lesson.isActive = true
              and p.lesson.section.isActive = true
            order by p.completedAt asc, p.id asc
            """)
    List<Object[]> findAllCompletedByUserOrdered(@Param("userId") Long userId);

}
