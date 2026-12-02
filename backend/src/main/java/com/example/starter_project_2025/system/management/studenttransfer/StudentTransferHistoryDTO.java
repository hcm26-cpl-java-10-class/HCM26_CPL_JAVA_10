package com.example.starter_project_2025.system.management.studenttransfer;

import java.time.LocalDateTime;

public record StudentTransferHistoryDTO(
        Long id,
        Long transferId,
        Long studentId,
        String studentName,
        String action,
        String previousStatus,
        String newStatus,
        Long actionBy,
        String actionByName,
        LocalDateTime actionDate,
        String comment
) {}
