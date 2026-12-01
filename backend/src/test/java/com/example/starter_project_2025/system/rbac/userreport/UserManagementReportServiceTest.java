package com.example.starter_project_2025.system.rbac.userreport;

import com.example.starter_project_2025.system.demo.aicourse.AiTextClient;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.time.Instant;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserManagementReportServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private UserManagementReportRepository reportRepository;
    @Mock
    private AiTextClient aiTextClient;

    private UserManagementReportService service;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        service = new UserManagementReportService(
                userRepository, reportRepository, aiTextClient, objectMapper);
        when(userRepository.count()).thenReturn(10L);
        when(userRepository.countByIsActive(true)).thenReturn(8L);
        when(userRepository.countCurrentlyLockedAccounts(any(Instant.class))).thenReturn(1L);
        when(reportRepository.countUsersByRole()).thenReturn(java.util.Collections.singletonList(new Object[]{"TEACHER", 5L}));
        when(reportRepository.countUsersByDepartment()).thenReturn(java.util.Collections.singletonList(new Object[]{"Engineering", 4L}));
        when(reportRepository.countRegistrationsByMonth(any(LocalDateTime.class))).thenReturn(List.of());
    }

    @Test
    void reportIncludesAccountCountsRoleDepartmentAndTwelveMonths() {
        UserManagementReportDTO report = service.getReport();

        assertEquals(10, report.totalUsers());
        assertEquals(8, report.activeUsers());
        assertEquals(2, report.inactiveUsers());
        assertEquals(1, report.lockedUsers());
        org.mockito.Mockito.verify(userRepository).countCurrentlyLockedAccounts(any(Instant.class));
        assertEquals(List.of(new UserManagementReportDTO.DistributionItem("TEACHER", 5)),
                report.roleDistribution());
        assertEquals(List.of(new UserManagementReportDTO.DistributionItem("Engineering", 4)),
                report.departmentDistribution());
        assertEquals(12, report.monthlyRegistrations().size());
        assertEquals(0, report.monthlyRegistrations().get(0).count());
    }

    @Test
    void aiAnalysisReturnsOnlyConciseStructuredText() throws Exception {
        when(aiTextClient.generateJson(anyString(), anyList(), anyDouble())).thenReturn(
                objectMapper.readTree("""
                        {"summary":"Ten accounts are registered.","highlights":["Eight are active."],"recommendations":["Review locked accounts."]}
                        """));

        UserManagementAiReportDTO analysis = service.analyze();

        assertEquals("Ten accounts are registered.", analysis.summary());
        assertEquals(List.of("Eight are active."), analysis.highlights());
        assertEquals(List.of("Review locked accounts."), analysis.recommendations());
    }
}
