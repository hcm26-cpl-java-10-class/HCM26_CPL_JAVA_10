package com.example.starter_project_2025.system.rbac.userreport;

import java.util.List;

public record UserManagementAiReportDTO(
        String summary,
        List<String> highlights,
        List<String> recommendations
) {
}
