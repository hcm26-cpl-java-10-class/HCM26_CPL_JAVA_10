package com.example.starter_project_2025.system.demo.department;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DepartmentAuditRepository extends JpaRepository<DepartmentAuditLog, Long> {
    List<DepartmentAuditLog> findAllByDepartmentIdOrderByCreatedAtDesc(Long departmentId);
}
