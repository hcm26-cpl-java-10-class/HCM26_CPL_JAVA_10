package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Repository
public interface CertificateRepository extends BaseCrudRepository<Certificate, Long> {
    boolean existsByUser_IdAndCourse_Id(Long userId, Long courseId);
    Optional<Certificate> findByVerificationToken(UUID verificationToken);
    Optional<Certificate> findByUser_IdAndCourse_Id(Long userId, Long courseId);
    @org.springframework.data.jpa.repository.EntityGraph(attributePaths = {"course", "course.categories"})
    List<Certificate> findAllByUser_Id(Long userId);

    @Query("select c.user.id from Certificate c where c.course.id = :courseId")
    Set<Long> findUserIdsByCourseId(@Param("courseId") Long courseId);

    @Query("select c.user.id, c.course.id from Certificate c where c.course.id in :courseIds")
    List<Object[]> findUserCoursePairsByCourseIds(@Param("courseIds") Collection<Long> courseIds);

    @Query("""
            select c.issuedAt, count(c.id)
            from Certificate c
            where c.course.id in :courseIds
              and (c.status is null or c.status = com.example.starter_project_2025.system.demo.certificate.CertificateStatus.ACTIVE)
              and c.issuedAt >= :fromDate
              and c.issuedAt <= :toDate
            group by c.issuedAt
            order by c.issuedAt asc
            """)
    List<Object[]> countIssuedByDateAndCourseIds(
            @Param("courseIds") Collection<Long> courseIds,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );
}
