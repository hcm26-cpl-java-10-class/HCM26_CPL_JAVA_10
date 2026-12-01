package com.example.starter_project_2025.system.rbac.userreport;

import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/user-management-report")
@Tag(name = "User Management Report")
@PreAuthorize("hasAuthority('USER_READ')")
public class UserManagementReportController {

    private final UserManagementReportService reportService;

    @GetMapping
    public UserManagementReportDTO getReport() {
        return reportService.getReport();
    }

    @PostMapping("/ai-analysis")
    public UserManagementAiReportDTO analyze() {
        return reportService.analyze();
    }
}
