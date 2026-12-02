package com.example.starter_project_2025.system.management.studenttransfer;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record StudentTransferDTO(
        Long id,
        Long studentId,
        String studentCode,
        String studentName,
        String studentEmail,
        Long oldDepartmentId,
        String oldDepartmentName,
        Long newDepartmentId,
        String newDepartmentName,
        Long oldClassId,
        String oldClassName,
        Long newClassId,
        String newClassName,
        String reason,
        StudentTransferReasonCategory reasonCategory,
        String status,
        Long requestedBy,
        String requestedByName,
        Long approvedBy,
        String approvedByName,
        LocalDate effectiveDate,
        LocalDateTime requestDate,
        LocalDateTime decidedAt,
        String decisionReason
) {}
