package com.example.starter_project_2025.system.interview.repository;

import com.example.starter_project_2025.system.interview.domain.InterviewAuditLog;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InterviewAuditRepository extends JpaRepository<InterviewAuditLog, Long> {
}
