package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewTypeRepository extends JpaRepository<InterviewType, Long> {
    List<InterviewType> findAllByTenantIdAndIsActiveTrueOrderByNameAsc(Long tenantId);

    Optional<InterviewType> findByIdAndTenantId(Long id, Long tenantId);

    boolean existsByTenantIdAndNameIgnoreCase(Long tenantId, String name);

    boolean existsByTenantIdAndNameIgnoreCaseAndIdNot(Long tenantId, String name, Long id);
}
