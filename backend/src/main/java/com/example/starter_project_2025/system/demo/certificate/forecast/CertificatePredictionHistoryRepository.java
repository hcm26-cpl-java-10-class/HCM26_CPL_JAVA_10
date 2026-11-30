package com.example.starter_project_2025.system.demo.certificate.forecast;

import com.example.starter_project_2025.system.demo.enrollment.CourseEnrollment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface CertificatePredictionHistoryRepository
        extends JpaRepository<CertificatePredictionHistory, Long> {

    Optional<CertificatePredictionHistory> findByEnrollment_IdAndSnapshotDateAndModelVersion(
            Long enrollmentId,
            LocalDate snapshotDate,
            String modelVersion
    );

    List<CertificatePredictionHistory> findTop14ByEnrollment_IdOrderBySnapshotDateDescPredictedAtDesc(
            Long enrollmentId
    );

    @Query("""
            select h from CertificatePredictionHistory h
            where h.enrollment.id in :enrollmentIds
              and h.snapshotDate = :snapshotDate
              and h.modelVersion = :modelVersion
            """)
    List<CertificatePredictionHistory> findAllByEnrollmentIdsAndDateAndModel(
            @Param("enrollmentIds") Collection<Long> enrollmentIds,
            @Param("snapshotDate") LocalDate snapshotDate,
            @Param("modelVersion") String modelVersion
    );

    // ---- Batch read queries for Forecast signal extraction (read-only, scoped within certificate module) ----

    @Query("""
            select distinct e from CourseEnrollment e
            join fetch e.user u
            left join fetch u.departments
            join fetch e.course c
            where e.isActive = true
              and u.isActive = true
              and c.id in :courseIds
            """)
    List<CourseEnrollment> findActiveEnrollmentsForCourses(@Param("courseIds") Collection<Long> courseIds);

    @Query("""
            select distinct e from CourseEnrollment e
            join fetch e.user u
            left join fetch u.departments
            join fetch e.course c
            where e.id = :enrollmentId
            """)
    Optional<CourseEnrollment> findEnrollmentWithMeta(@Param("enrollmentId") Long enrollmentId);

    /**
     * Returns [enrollmentId, completed, completedAt, lastAccessedAt, studySeconds]
     * strictly for active lessons in active sections (matching certificate eligibility rules).
     */
    @Query("""
            select p.enrollment.id, p.completed, p.completedAt, p.lastAccessedAt, coalesce(p.studySeconds, 0L)
            from LessonProgress p
            join p.lesson l
            join l.section s
            where p.enrollment.id in :enrollmentIds
              and l.isActive = true
              and s.isActive = true
            """)
    List<Object[]> findActiveLessonProgressByEnrollmentIds(@Param("enrollmentIds") Collection<Long> enrollmentIds);

    /**
     * Returns [courseId, activeLessonCount, totalDurationMinutes].
     */
    @Query("""
            select s.course.id, count(l.id), coalesce(sum(coalesce(l.duration, 0L)), 0L)
            from Lesson l
            join l.section s
            where s.course.id in :courseIds
              and l.isActive = true
              and s.isActive = true
            group by s.course.id
            """)
    List<Object[]> findActiveLessonStatsByCourseIds(@Param("courseIds") Collection<Long> courseIds);
}
