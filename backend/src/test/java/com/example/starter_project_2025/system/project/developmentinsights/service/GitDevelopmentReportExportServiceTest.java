package com.example.starter_project_2025.system.project.developmentinsights.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos;
import com.itextpdf.kernel.pdf.PdfDocument;
import com.itextpdf.kernel.pdf.PdfReader;
import com.itextpdf.kernel.pdf.canvas.parser.PdfTextExtractor;
import java.io.ByteArrayInputStream;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

class GitDevelopmentReportExportServiceTest {
    private GitActivityService activity;
    private GitDevelopmentReportExportService exports;
    private GitActivityDtos.ProjectDevelopmentReport projectReport;
    private GitActivityDtos.SprintDevelopmentReport sprintReport;

    @BeforeEach
    void setUp() {
        activity = mock(GitActivityService.class);
        var access = mock(com.example.starter_project_2025.system.project.workspace.service.WorkspaceAccessService.class);
        var actor = mock(com.example.starter_project_2025.system.rbac.user.User.class);
        when(access.requireUser(false)).thenReturn(actor);
        when(access.permitted(actor, "PROJECT_REPORT_EXPORT")).thenReturn(true);
        exports = new GitDevelopmentReportExportService(activity, access);
        var summary = new GitActivityDtos.GitActivitySummary(3, 1, 2, 1, 1, 0);
        var traceability = new GitActivityDtos.TaskTraceability(1, 1, 1, 2, 1);
        var developer = new GitActivityDtos.DeveloperActivityRow(101L, 201L, "Nguy\u1EC5n An", "nguyen-an",
                false, false, 3, 1, 2, 1, 2, Instant.parse("2026-11-20T12:00:00Z"), 0, 3);
        var unmapped = new GitActivityDtos.DeveloperActivityRow(null, 301L, "octocat", "octocat",
                true, false, 1, 0, 0, 0, 1, Instant.parse("2026-11-19T08:00:00Z"));
        var trend = List.of(
                new GitActivityDtos.ActivityTrendPoint("19/11", LocalDate.parse("2026-11-19"), 2, 0),
                new GitActivityDtos.ActivityTrendPoint("20/11", LocalDate.parse("2026-11-20"), 1, 1));
        projectReport = new GitActivityDtos.ProjectDevelopmentReport(10L, 10L, "D\u1EF1 \u00E1n m\u1EABu", "owner/repo",
                "https://github.com/owner/repo", true, true, 5, 1, 1, 1, 2,
                summary, traceability, List.of(unmapped, developer), trend);
        sprintReport = new GitActivityDtos.SprintDevelopmentReport(
                new GitActivityDtos.SprintOverview(77L, "Sprint demo", LocalDateTime.parse("2026-11-17T00:00:00"),
                        LocalDateTime.parse("2026-11-23T23:59:59"), 5, 1, 1, 1, 2, 3),
                summary, traceability, List.of(developer), trend, true, true);
    }

    @Test
    void projectPdfAndExcelUseTheSelectedReportScopeAndFilters() throws Exception {
        LocalDate from = LocalDate.parse("2026-11-19");
        LocalDate to = LocalDate.parse("2026-11-20");
        when(activity.projectDevelopmentReport(3L, 10L, 77L, from, to, 101L, null)).thenReturn(projectReport);

        var pdf = exports.project(3L, 10L, 77L, 101L, from, to,
                GitDevelopmentReportExportService.Format.PDF);
        var excel = exports.project(3L, 10L, 77L, 101L, from, to,
                GitDevelopmentReportExportService.Format.EXCEL);

        assertThat(pdf.fileName()).isEqualTo("d-n-m-u-sprint-77.pdf");
        assertThat(pdf.contentType()).isEqualTo("application/pdf");
        assertThat(pdf.generatedAt()).isNotNull();
        assertThat(pdf.from()).isEqualTo(from);
        assertThat(pdf.to()).isEqualTo(to);
        try (PdfDocument document = new PdfDocument(new PdfReader(new ByteArrayInputStream(pdf.bytes())))) {
            String dashboard = PdfTextExtractor.getTextFromPage(document.getFirstPage());
            assertThat(dashboard).contains("D\u1EF1 \u00E1n m\u1EABu", "2026-11-19", "2026-11-20",
                    "Merge commits", "Commit trend", "Pull request outcome", "Task status", "Task traceability");
            assertThat(document.getFirstPage().getResources().getResourceNames(
                    com.itextpdf.kernel.pdf.PdfName.XObject)).hasSize(5);
            String details = PdfTextExtractor.getTextFromPage(document.getPage(2));
            assertThat(details).contains("Nguy\u1EC5n An", "octocat (unmapped GitHub account)",
                    "Merge commits", "Total commits", "PRs opened").doesNotContain("Status", "No activity");
            // Unsorted input: the developer with more total commits must come first.
            assertThat(details.indexOf("Nguy\u1EC5n An")).isLessThan(details.indexOf("octocat (unmapped"));
        }

        assertThat(excel.fileName()).isEqualTo("d-n-m-u-sprint-77.xlsx");
        assertThat(excel.sprintId()).isEqualTo(77L);
        assertThat(excel.developerId()).isEqualTo(101L);
        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(excel.bytes()))) {
            assertThat(workbook.getSheet("Development Report").getRow(0).getCell(0).getStringCellValue())
                    .contains("D\u1EF1 \u00E1n m\u1EABu");
            var developers = workbook.getSheet("Developer Activity");
            assertThat(developers.getRow(1).getCell(0).getStringCellValue()).isEqualTo("Nguy\u1EC5n An");
            assertThat(developers.getRow(0).getLastCellNum()).isEqualTo((short) 11);
            assertThat(developers.getRow(0).getCell(3).getStringCellValue()).isEqualTo("Merge commits");
            assertThat(developers.getRow(1).getCell(3).getNumericCellValue()).isEqualTo(1d);
            assertThat(developers.getRow(0).getCell(4).getStringCellValue()).isEqualTo("Total commits");
            assertThat(developers.getRow(1).getCell(4).getCellFormula()).isEqualTo("C2+D2");
            var evaluator = workbook.getCreationHelper().createFormulaEvaluator();
            assertThat(evaluator.evaluate(developers.getRow(1).getCell(4)).getNumberValue()).isEqualTo(4d);
            assertThat(evaluator.evaluate(developers.getRow(2).getCell(4)).getNumberValue()).isEqualTo(1d);
            assertThat(developers.getRow(2).getCell(0).getStringCellValue())
                    .isEqualTo("octocat (unmapped GitHub account)");
            developers.getRow(0).forEach(cell -> assertThat(cell.getStringCellValue()).isNotEqualTo("Status"));
            assertThat(workbook.getSheetAt(0).getSheetName()).isEqualTo("Dashboard");
            assertThat(workbook.getSheet("Dashboard").getDrawingPatriarch().getCharts()).hasSize(5);
            var chartData = workbook.getSheet("Chart Data");
            assertThat(chartData.getRow(2).getCell(0).getStringCellValue()).isEqualTo("20/11");
            assertThat(chartData.getRow(2).getCell(2).getNumericCellValue()).isEqualTo(1d);
            assertThat(allText(workbook)).contains("2026-11-19", "2026-11-20", "Sprint filter");
        }
        verify(activity, org.mockito.Mockito.times(2))
                .projectDevelopmentReport(3L, 10L, 77L, from, to, 101L, null);
    }

    @Test
    void projectAndSprintExportsUseTheChosenViolationOrderAndKeepOneCountPerCommit() throws Exception {
        var fewerViolations = new GitActivityDtos.DeveloperActivityRow(101L, 201L, "More commits", "more-commits",
                false, false, 10, 1, 0, 0, 2, Instant.parse("2026-11-20T12:00:00Z"), 1, 9);
        var moreViolations = new GitActivityDtos.DeveloperActivityRow(null, 301L, "More violations", "more-violations",
                true, false, 2, 0, 0, 0, 1, Instant.parse("2026-11-19T12:00:00Z"), 2, 0);
        var rows = List.of(fewerViolations, moreViolations);
        projectReport = new GitActivityDtos.ProjectDevelopmentReport(10L, 10L, "Violation ranking", "owner/repo", null,
                true, false, 5, 1, 1, 1, 2, projectReport.gitActivity(), projectReport.taskTraceability(), rows, projectReport.activityTrend());
        sprintReport = new GitActivityDtos.SprintDevelopmentReport(sprintReport.sprintOverview(), sprintReport.gitActivity(),
                sprintReport.taskTraceability(), rows, sprintReport.activityTrend(), true, false);
        when(activity.projectDevelopmentReport(3L, 10L, null, null, null, null, null)).thenReturn(projectReport);
        when(activity.sprintDevelopmentReport(3L, 77L)).thenReturn(sprintReport);
        var pdf = exports.project(3L, 10L, null, null, null, null, null,
                GitDevelopmentReportExportService.Format.PDF, DeveloperActivityOrder.Order.VIOLATING_COMMITS);
        try (var document = new PdfDocument(new PdfReader(new ByteArrayInputStream(pdf.bytes())))) {
            String details = PdfTextExtractor.getTextFromPage(document.getPage(2));
            assertThat(details).contains("Violating", "commits");
            assertThat(details).contains("pass rate", "90.00%", "0.00%");
            assertThat(details.indexOf("More violations")).isLessThan(details.indexOf("More commits"));
        }
        var excel = exports.sprint(3L, 77L, GitDevelopmentReportExportService.Format.EXCEL,
                DeveloperActivityOrder.Order.VIOLATING_COMMITS);
        try (var workbook = new XSSFWorkbook(new ByteArrayInputStream(excel.bytes()))) {
            var sheet = workbook.getSheet("Developer Activity");
            assertThat(sheet.getRow(0).getCell(5).getStringCellValue()).isEqualTo("Violating commits");
            assertThat(sheet.getRow(1).getCell(0).getStringCellValue()).startsWith("More violations");
            assertThat(sheet.getRow(1).getCell(5).getNumericCellValue()).isEqualTo(2d);
            assertThat(sheet.getRow(2).getCell(5).getNumericCellValue()).isEqualTo(1d);
            assertThat(sheet.getRow(0).getCell(6).getStringCellValue()).isEqualTo("Commit pass rate");
            assertThat(sheet.getRow(1).getCell(6).getNumericCellValue()).isZero();
            assertThat(sheet.getRow(2).getCell(6).getNumericCellValue()).isEqualTo(0.9d);
            assertThat(sheet.getRow(2).getCell(6).getCellStyle().getDataFormatString()).contains("%");
            assertThat(sheet.getRow(2).getCell(6).getCellStyle().getFontIndex()).isNotEqualTo(sheet.getRow(2).getCell(5).getCellStyle().getFontIndex());
            assertThat(workbook.getFontAt(sheet.getRow(2).getCell(6).getCellStyle().getFontIndex()).getColor())
                    .isEqualTo(org.apache.poi.ss.usermodel.IndexedColors.GREEN.getIndex());
            assertThat(workbook.getFontAt(sheet.getRow(2).getCell(5).getCellStyle().getFontIndex()).getColor())
                    .isEqualTo(org.apache.poi.ss.usermodel.IndexedColors.RED.getIndex());
            assertThat(allText(workbook)).contains("Most violating commits");
        }
    }

    @Test
    void sprintExportUsesOnlyTheRequestedSprintReport() throws Exception {
        when(activity.sprintDevelopmentReport(3L, 77L)).thenReturn(sprintReport);

        var file = exports.sprint(3L, 77L, GitDevelopmentReportExportService.Format.EXCEL);

        assertThat(file.sprintId()).isEqualTo(77L);
        assertThat(file.fileName()).isEqualTo("sprint-77.xlsx");
        assertThat(file.generatedAt()).isNotNull();
        try (XSSFWorkbook workbook = new XSSFWorkbook(new ByteArrayInputStream(file.bytes()))) {
            assertThat(workbook.getSheet("Development Report").getRow(4).getCell(1).getStringCellValue())
                    .isEqualTo("Sprint demo");
            assertThat(allText(workbook)).contains("2026-11-17T00:00", "2026-11-23T23:59:59");
        }
        verify(activity).sprintDevelopmentReport(3L, 77L);
    }

    @Test
    void deniedReportReadDoesNotCreateAnExportFile() {
        when(activity.projectDevelopmentReport(3L, 10L, null, null, null, null, null))
                .thenThrow(new AccessDeniedException("Workspace report access denied"));

        assertThatThrownBy(() -> exports.project(3L, 10L, null, null, null, null,
                GitDevelopmentReportExportService.Format.PDF))
                .isInstanceOf(AccessDeniedException.class);
    }

    private static String allText(XSSFWorkbook workbook) {
        StringBuilder result = new StringBuilder();
        workbook.forEach(sheet -> sheet.forEach(row -> row.forEach(cell -> result.append(cell.toString()).append('\n'))));
        return result.toString();
    }
}
