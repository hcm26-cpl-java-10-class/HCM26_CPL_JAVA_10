package com.example.starter_project_2025.system.rbac.userreport;

import java.util.List;

public record UserManagementReportDTO(
        long totalUsers,
        long activeUsers,
        long inactiveUsers,
        long lockedUsers,
        List<DistributionItem> roleDistribution,
        List<DistributionItem> departmentDistribution,
        List<MonthlyUserCount> monthlyRegistrations
) {
    public record DistributionItem(String name, long count) {
    }

    public record MonthlyUserCount(String month, long count) {
    }
}
