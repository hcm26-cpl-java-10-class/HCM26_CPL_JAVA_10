package com.example.starter_project_2025.system.demo.course;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CourseRepository extends BaseCrudRepository<Course, Long> {

    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findLockedForAssessment(Long id);

    @Query("select distinct c from Course c left join fetch c.categories where c.isActive = true "
            + "and c.status = com.example.starter_project_2025.system.demo.course.CourseStatus.PUBLISHED")
    List<Course> findRecommendationCatalog();

    boolean existsByName(String name);

    Optional<Course> findFirstBySyllabus_IdAndSourceTopicScopeKey(Long syllabusId, String key);

    @Query("select c.name from Course c")
    List<String> findAllCourseNames();

    List<Course> findBySyllabus_Id(Long syllabusId);
    boolean existsByThumbnailUrlEndingWith(String suffix);

    @Query("select case when count(distinct c.id) > 0 then true else false end from Course c left join c.syllabus s left join c.additionalSyllabuses a where s.id = :syllabusId or a.id = :syllabusId")
    boolean existsBySyllabus_Id(Long syllabusId);

    boolean existsByCategories_Id(Long categoryId);

    @Query("""
        select cat.id, count(distinct c.id)
        from Course c
        join c.categories cat
        where c.status = com.example.starter_project_2025.system.demo.course.CourseStatus.PUBLISHED
          and c.isActive = true
        group by cat.id
    """)
    List<Object[]> countPublishedByCategory();

    @Query("""
        select c.id, cat.id from Course c join c.categories cat
        where c.status = com.example.starter_project_2025.system.demo.course.CourseStatus.PUBLISHED
          and c.isActive = true
    """)
    List<Object[]> findPublishedCourseCategoryIds();

    Optional<Course> findByName(String name);
}
