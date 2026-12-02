package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import org.springframework.stereotype.Repository;
import java.util.Optional;
import java.util.List;

@Repository
public interface DepartmentRepository
        extends BaseCrudRepository<Department, Long> {

    long countByIdIn(Iterable<Long> ids);

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByCodeIgnoreCaseAndIdNot(
            String code, Long id
    );

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(
            String name, Long id
    );

    Optional<Department> findByCodeIgnoreCase(String code);

    List<Department> findByParentIsNull();

    List<Department> findByParentId(Long parentId);

    boolean existsByParentIdAndStatus(Long parentId, DepartmentStatus status);

    List<Department> findByLocationId(Long locationId);

    boolean existsByLocationId(Long locationId);

}
