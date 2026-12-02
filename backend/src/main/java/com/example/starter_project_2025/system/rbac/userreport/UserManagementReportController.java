package com.example.starter_project_2025.system.rbac.userreport;

import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.nio.charset.StandardCharsets;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/user-management-report")
@Tag(name = "User Management Report")
@PreAuthorize("hasAuthority('USER_READ')")
public class UserManagementReportController {

    private final UserManagementReportService reportService;

    @GetMapping
    public UserManagementReportDTO getReport(
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate,
            @RequestParam(required = false) Long roleId,
            @RequestParam(required = false) Long departmentId,
            @RequestParam(defaultValue = "false") boolean withoutDepartment,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String activityStatus,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "DESC") String sortDirection) {
        return reportService.getReport(toFilter(
                fromDate, toDate, roleId, departmentId, withoutDepartment, status, activityStatus,
                search, page, size, sortBy, sortDirection));
    }

    @GetMapping(value = "/export", produces = "text/csv")
    public ResponseEntity<byte[]> exportCsv(
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate,
            @RequestParam(required = false) Long roleId,
            @RequestParam(required = false) Long departmentId,
            @RequestParam(defaultValue = "false") boolean withoutDepartment,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String activityStatus,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "DESC") String sortDirection) {
        byte[] report = reportService.exportCsv(toFilter(
                fromDate, toDate, roleId, departmentId, withoutDepartment, status, activityStatus,
                search, page, size, sortBy, sortDirection));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"user-management-report.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(report);
    }

    @PostMapping("/ai-analysis")
    public UserManagementAiReportDTO analyze(
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate,
            @RequestParam(required = false) Long roleId,
            @RequestParam(required = false) Long departmentId,
            @RequestParam(defaultValue = "false") boolean withoutDepartment,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String activityStatus,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "DESC") String sortDirection) {
        return reportService.analyze(toFilter(
                fromDate, toDate, roleId, departmentId, withoutDepartment, status, activityStatus,
                search, page, size, sortBy, sortDirection));
    }

    private static UserManagementReportFilter toFilter(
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
            String sortDirection) {
        return new UserManagementReportFilter(
                fromDate, toDate, roleId, departmentId, withoutDepartment, status, activityStatus,
                search, page, size, sortBy, sortDirection);
    }
}
