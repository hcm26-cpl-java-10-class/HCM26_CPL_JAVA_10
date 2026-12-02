package com.example.starter_project_2025.system.syllabus.importexport;

import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusImportResponses.ImportSummary;
import com.example.starter_project_2025.system.syllabus.entity.*;
import com.example.starter_project_2025.system.syllabus.repository.*;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.*;

/** Validates a workbook before any persistence and commits all sheets atomically. */
@Service
@RequiredArgsConstructor
public class SyllabusImportService {
    private final SyllabusImportValidator validator;
    private final SyllabusRepository syllabuses;
    private final SyllabusCloRepository clos;
    private final SyllabusSectionRepository sections;
    private final SyllabusTopicRepository topics;
    private final EntityManager entityManager;

    @Value("${app.syllabus.demo-import-enabled:${SYLLABUS_DEMO_IMPORT_ENABLED:false}}")
    private boolean enabled;

    @Value("${app.syllabus.import-enabled:${SYLLABUS_IMPORT_ENABLED:false}}")
    private boolean generalEnabled;

    @Transactional(readOnly = true)
    public ImportSummary validateExcel(MultipartFile file) {
        return validator.plan(file, enabled || generalEnabled, !generalEnabled).summary();
    }

    @Transactional(rollbackFor = Exception.class)
    public ImportSummary importExcel(MultipartFile file) {
        // Always revalidate on submission. No dependency on a previous Validate request.
        var plan = validator.plan(file, enabled || generalEnabled, !generalEnabled);
        // Parents must exist before child inserts. Flush is NOT commit.
        for (var batch : plan.syllabuses()) batch.apply();
        saveBatches(syllabuses, plan.syllabuses());
        for (var batch : plan.clos()) batch.apply();
        saveBatches(clos, plan.clos());
        for (var batch : plan.sections()) batch.apply();
        saveBatches(sections, plan.sections());
        for (var batch : plan.topics()) batch.apply();
        saveBatches(topics, plan.topics());
        entityManager.flush();
        return plan.summary();
    }

    private <T extends com.example.starter_project_2025.base.crud.domain.BaseEntity> void saveBatches(
            org.springframework.data.jpa.repository.JpaRepository<T, Long> repository,
            List<SyllabusImportValidator.Change<T>> changes) {
        for (int from = 0; from < changes.size(); from += 500) {
            var batch = changes.subList(from, Math.min(from + 500, changes.size()));
            repository.saveAll(batch.stream().map(SyllabusImportValidator.Change::entity).toList());
            // Keep managed parents available for child references; don't clear the context.
            entityManager.flush();
        }
    }
}
