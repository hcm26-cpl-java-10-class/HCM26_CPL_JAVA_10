package com.example.starter_project_2025.system.demo.department;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface DepartmentOutboxRepository
        extends JpaRepository<DepartmentOutboxEvent, UUID> {

    boolean existsByEventKey(String eventKey);
}
