package com.example.starter_project_2025.system.syllabus.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import com.example.starter_project_2025.system.syllabus.entity.SyllabusClo;

public interface SyllabusCloRepository
        extends JpaRepository<SyllabusClo, Long> {

    List<SyllabusClo> findBySyllabus_IdOrderByOrderIndexAsc(
            Long syllabusId
    );

    long countBySyllabus_Id(Long syllabusId);

    @Query("select distinct c.syllabus.id from SyllabusClo c")
    List<Long> syllabusIdsWithClos();
}