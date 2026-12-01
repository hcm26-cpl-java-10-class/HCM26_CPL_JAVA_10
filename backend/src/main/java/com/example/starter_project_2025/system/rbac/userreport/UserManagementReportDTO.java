package com.example.starter_project_2025.system.rbac.userreport;

import java.time.LocalDateTime;
import java.util.List;

public record UserManagementReportDTO(
        long totalUsers,
        long newUsersInPeriod,
        long activeUsers,
        long inactiveUsers,
        long lockedUsers,
        long usersWithoutDepartment,
        long neverLoggedInUsers,
        long inactiveOver90DaysUsers,
        long previousNewUsersInPeriod,
        List<DistributionItem> roleDistribution,
        List<DistributionItem> departmentDistribution,
        List<MonthlyRegistration> monthlyRegistrations,
        List<FilterOption> roles,
        List<FilterOption> departments,
        List<UserRow> users,
        int page,
        int size,
        long totalPages,
        long totalElements
) {
    public record DistributionItem(Long id, String name, long count) {}

    public record MonthlyRegistration(String month, long count) {}

    public record FilterOption(Long id, String name) {}

    public record UserRow(
            Long id,
            String name,
            String email,
            String username,
            List<String> roles,
            List<String> departments,
            String status,
            LocalDateTime createdAt
    ) {}
}
