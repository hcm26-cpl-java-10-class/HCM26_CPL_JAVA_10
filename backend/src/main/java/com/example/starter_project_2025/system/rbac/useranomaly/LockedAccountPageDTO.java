package com.example.starter_project_2025.system.rbac.useranomaly;

import java.time.Instant;
import java.util.List;

public record LockedAccountPageDTO(
        List<LockedAccount> content,
        int number,
        int size,
        long totalElements,
        int totalPages
) {
    public record LockedAccount(
            Long userId,
            String email,
            String fullName,
            String lockStatus,
            Instant lockedUntil,
            boolean requiresAdminUnlock
    ) {
    }
}
