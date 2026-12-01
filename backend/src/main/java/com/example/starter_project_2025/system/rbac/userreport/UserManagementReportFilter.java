package com.example.starter_project_2025.system.rbac.userreport;

import java.time.LocalDate;

public record UserManagementReportFilter(
        LocalDate fromDate,
        LocalDate toDate,
        Long roleId,
        Long departmentId,
        boolean withoutDepartment,
        String status,
        String activityStatus,
        String search,
        int page,
        int size,
        String sortBy,
        String sortDirection
) {}
