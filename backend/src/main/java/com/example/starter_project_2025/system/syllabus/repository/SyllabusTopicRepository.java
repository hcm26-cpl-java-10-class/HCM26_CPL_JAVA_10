package com.example.starter_project_2025.system.syllabus.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import com.example.starter_project_2025.system.syllabus.entity.SyllabusTopic;

public interface SyllabusTopicRepository
        extends JpaRepository<SyllabusTopic, Long> {

    List<SyllabusTopic> findBySection_IdOrderByOrderIndexAsc(
            Long sectionId
    );

    long countBySection_Id(Long sectionId);

    @Query("select distinct t.section.id from SyllabusTopic t")
    List<Long> sectionIdsWithTopics();
}