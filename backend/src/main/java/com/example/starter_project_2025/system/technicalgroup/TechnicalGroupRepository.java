package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface TechnicalGroupRepository extends BaseCrudRepository<TechnicalGroup, Long> {

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCaseAndIdNot(String code, Long id);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);

    Optional<TechnicalGroup> findByCodeIgnoreCase(String code);

    Optional<TechnicalGroup> findByNameIgnoreCase(String name);

    List<TechnicalGroup> findByIsActiveTrueOrderByDisplayOrderAscNameAsc();
}
