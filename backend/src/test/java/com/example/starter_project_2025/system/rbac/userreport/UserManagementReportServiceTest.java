package com.example.starter_project_2025.system.rbac.userreport;

import com.example.starter_project_2025.system.demo.aicourse.AiTextClient;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserManagementReportServiceTest {

    @Mock
    private UserManagementReportRepository reportRepository;
    @Mock
    private AiTextClient aiTextClient;

    private UserManagementReportService service;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final UserManagementReportFilter filter = new UserManagementReportFilter(
            LocalDate.now().minusMonths(1),
            LocalDate.now(),
            1L,
            2L,
            false,
            "ACTIVE",
            "NEVER_LOGGED_IN",
            " engineer ",
            0,
            20,
            "name",
            "ASC");

    @BeforeEach
    void setUp() {
        service = new UserManagementReportService(reportRepository, aiTextClient, objectMapper);
        when(reportRepository.findReportUsers(
                any(), any(), any(), any(), anyBoolean(), any(), any(), any(), anyString(), any(Pageable.class)))
                .thenReturn(Page.empty());
        when(reportRepository.countReportStatuses(
                any(), any(), any(), any(), anyBoolean(), any(), any(), any(), anyString()))
                .thenReturn(List.<Object[]>of(new Object[]{10L, 8L, 2L, 1L, 4L, 3L, 2L}));
        when(reportRepository.countRegistrationsByMonth(
                any(), any(), any(), any(), anyBoolean(), any(), any(), any(), anyString()))
                .thenReturn(List.of());
        when(reportRepository.countUsersByRole(
                any(), any(), any(), any(), anyBoolean(), any(), any(), any(), anyString()))
                .thenReturn(List.<Object[]>of(new Object[]{1L, "TEACHER", 5L}));
        when(reportRepository.countUsersByDepartment(
                any(), any(), any(), any(), anyBoolean(), any(), any(), any(), anyString()))
                .thenReturn(List.<Object[]>of(new Object[]{2L, "Engineering", 4L}));
        when(reportRepository.findActiveRoles()).thenReturn(List.<Object[]>of(new Object[]{1L, "TEACHER"}));
        when(reportRepository.findActiveDepartments()).thenReturn(List.<Object[]>of(new Object[]{2L, "Engineering"}));
    }

    @Test
    void reportIncludesFilteredCountsDistributionsAndRegistrationMonths() {
        UserManagementReportDTO report = service.getReport(filter);

        assertEquals(10, report.totalUsers());
        assertEquals(8, report.activeUsers());
        assertEquals(2, report.inactiveUsers());
        assertEquals(1, report.lockedUsers());
        assertEquals(4, report.usersWithoutDepartment());
        assertEquals(List.of(new UserManagementReportDTO.DistributionItem(1L, "TEACHER", 5L)),
                report.roleDistribution());
        assertEquals(List.of(
                        new UserManagementReportDTO.DistributionItem(2L, "Engineering", 4L),
                        new UserManagementReportDTO.DistributionItem(null, "No department", 4L)),
                report.departmentDistribution());
        assertEquals(2, report.monthlyRegistrations().size());
        assertEquals(0, report.monthlyRegistrations().get(0).count());
    }

    @Test
    void analysisReturnsStructuredTextForAggregatedReport() throws Exception {
        when(aiTextClient.generateJson(anyString(), anyList(), anyDouble())).thenReturn(
                objectMapper.readTree("""
                        {"summary":"Ten accounts are registered.","highlights":["Eight are active."],"recommendations":["Review locked accounts."]}
                        """));

        UserManagementAiReportDTO analysis = service.analyze(filter);

        assertEquals("Ten accounts are registered.", analysis.summary());
        assertEquals(List.of("Eight are active."), analysis.highlights());
        assertEquals(List.of("Review locked accounts."), analysis.recommendations());
    }
}
