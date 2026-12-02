package com.example.starter_project_2025.system.project.developmentinsights.service;

import com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos;
import com.example.starter_project_2025.system.project.developmentinsights.service.GitReportModel.Metric;
import com.example.starter_project_2025.system.project.developmentinsights.service.GitReportModel.MetricGroup;
import com.example.starter_project_2025.system.project.developmentinsights.service.GitReportModel.TaskBreakdown;
import com.example.starter_project_2025.system.project.workspace.service.WorkspaceAccessService;
import java.io.IOException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

/** Server-side PDF/Excel export built only from the already scoped report read models. */
@Service
public class GitDevelopmentReportExportService {
    private final GitActivityService activity;
    private final WorkspaceAccessService access;
    private final GitReportChartRenderer charts = new GitReportChartRenderer();
    private final GitReportPdfRenderer pdf = new GitReportPdfRenderer(charts);
    private final GitReportExcelRenderer excel = new GitReportExcelRenderer();

    public GitDevelopmentReportExportService(GitActivityService activity, WorkspaceAccessService access) {
        this.activity = activity;
        this.access = access;
    }

    public ExportFile project(Long workspaceId, Long projectId, Long sprintId, Long developerId,
                               LocalDate from, LocalDate to, Format format) throws IOException {
        return project(workspaceId, projectId, sprintId, developerId, null, from, to, format);
    }

    public ExportFile project(Long workspaceId, Long projectId, Long sprintId, Long developerId, Long contributorId,
                               LocalDate from, LocalDate to, Format format) throws IOException {
        return project(workspaceId, projectId, sprintId, developerId, contributorId, from, to, format,
                DeveloperActivityOrder.Order.TOTAL_COMMITS);
    }

    public ExportFile project(Long workspaceId, Long projectId, Long sprintId, Long developerId, Long contributorId,
                               LocalDate from, LocalDate to, Format format, DeveloperActivityOrder.Order developerSort) throws IOException {
        requireExport();
        GitActivityDtos.ProjectDevelopmentReport report = activity.projectDevelopmentReport(
                workspaceId, projectId, sprintId, from, to, developerId, contributorId);
        String name = safeName(report.projectName() == null ? "project" : report.projectName());
        String period = sprintId == null ? "project" : "sprint-" + sprintId;

        List<Metric> scope = new ArrayList<>();
        scope.add(new Metric("Repository", repositoryLabel(report.repositoryName(), report.repositoryConfigured())));
        if (sprintId != null) scope.add(new Metric("Sprint filter", sprintId));
        if (developerId != null) {
            scope.add(new Metric("Developer filter", developerName(report.developerActivity(),
                    row -> developerId.equals(row.developerId()), "Developer " + developerId)));
        }
        if (contributorId != null) {
            scope.add(new Metric("Developer filter", developerName(report.developerActivity(),
                    row -> contributorId.equals(row.contributorId()), "GitHub account " + contributorId)));
        }
        if (from != null) scope.add(new Metric("From date", from.toString()));
        if (to != null) scope.add(new Metric("To date", to.toString()));

        TaskBreakdown tasks = new TaskBreakdown(report.totalTasks(), report.todoTasks(), report.inProgressTasks(),
                report.reviewTasks(), report.doneTasks());
        GitReportModel model = model("Development Report - " + report.projectName(), scope, report.gitActivity(),
                report.taskTraceability(), tasks, null, report.developerActivity(), report.activityTrend(), developerSort);
        return export(model, name + "-" + period, from, to, developerId, sprintId, format);
    }

    public ExportFile sprint(Long workspaceId, Long sprintId, Format format) throws IOException {
        return sprint(workspaceId, sprintId, format, DeveloperActivityOrder.Order.TOTAL_COMMITS);
    }

    public ExportFile sprint(Long workspaceId, Long sprintId, Format format, DeveloperActivityOrder.Order developerSort) throws IOException {
        requireExport();
        GitActivityDtos.SprintDevelopmentReport report = activity.sprintDevelopmentReport(workspaceId, sprintId);
        var overview = report.sprintOverview();
        List<Metric> scope = List.of(
                new Metric("Sprint", overview.name()),
                new Metric("Sprint dates", overview.startDate() + " — " + overview.endDate()),
                new Metric("Repository", report.repositoryConfigured() ? "Connected" : "Not connected"));
        TaskBreakdown tasks = new TaskBreakdown(overview.totalTasks(), overview.todoTasks(),
                overview.inProgressTasks(), overview.reviewTasks(), overview.doneTasks());
        GitReportModel model = model("Sprint Development Report - " + overview.name(), scope, report.gitActivity(),
                report.taskTraceability(), tasks, overview.unfinishedTasks(), report.developerActivity(),
                report.activityTrend(), developerSort);
        return export(model, "sprint-" + sprintId, null, null, null, sprintId, format);
    }

    private void requireExport() {
        if (!access.permitted(access.requireUser(false), "PROJECT_REPORT_EXPORT")) {
            throw new AccessDeniedException("Project report export permission is required");
        }
    }

    private GitReportModel model(String title, List<Metric> scope, GitActivityDtos.GitActivitySummary git,
                                 GitActivityDtos.TaskTraceability trace, TaskBreakdown tasks, Long unfinishedTasks,
                                 List<GitActivityDtos.DeveloperActivityRow> developers,
                                 List<GitActivityDtos.ActivityTrendPoint> trend, DeveloperActivityOrder.Order developerSort) {
        long activeDevelopers = developers.stream().filter(row -> !row.noActivity()).count();
        String traced = tasks.total() == 0 ? "—"
                : Math.round(100.0 * Math.max(0, tasks.total() - trace.tasksWithoutGitActivity()) / tasks.total()) + "%";
        List<Metric> kpis = List.of(
                new Metric("Commits", git.totalCommits()),
                new Metric("Merge commits", git.mergeCommits()),
                new Metric("PRs merged", git.mergedPullRequests()),
                new Metric("Active developers", activeDevelopers),
                new Metric("Tasks with Git activity", traced));

        List<Metric> taskRows = new ArrayList<>(List.of(
                new Metric("Total tasks", tasks.total()),
                new Metric("To do", tasks.todo()),
                new Metric("In progress", tasks.inProgress()),
                new Metric("In review", tasks.review()),
                new Metric("Done", tasks.done())));
        if (unfinishedTasks != null) taskRows.add(new Metric("Unfinished tasks", unfinishedTasks));
        List<MetricGroup> groups = List.of(
                new MetricGroup("Git activity", List.of(
                        new Metric("Commits", git.totalCommits()),
                        new Metric("Merge commits", git.mergeCommits()),
                        new Metric("PRs opened", git.totalPullRequests()),
                        new Metric("PRs merged", git.mergedPullRequests()),
                        new Metric("PRs still open", git.openPullRequests()),
                        new Metric("PRs closed without merge", git.closedWithoutMergePullRequests()))),
                new MetricGroup("Tasks", taskRows),
                new MetricGroup("Task traceability", List.of(
                        new Metric("Tasks with commits", trace.tasksWithCommits()),
                        new Metric("Tasks with pull requests", trace.tasksWithPullRequests()),
                        new Metric("Tasks without Git activity", trace.tasksWithoutGitActivity()),
                        new Metric("Commits without Task links", trace.unmappedCommits()),
                        new Metric("PRs without Task links", trace.unmappedPullRequests()))));
        List<Metric> reportScope = new ArrayList<>(scope);
        reportScope.add(new Metric("Developer order", developerSort == DeveloperActivityOrder.Order.VIOLATING_COMMITS
                ? "Most violating commits" : "Most total commits"));
        return new GitReportModel(title, Instant.now(), reportScope, kpis, groups, git, trace, tasks,
                developers.stream().sorted(DeveloperActivityOrder.comparator(developerSort)).toList(),
                trend == null ? List.of() : trend);
    }

    private ExportFile export(GitReportModel model, String baseName, LocalDate from, LocalDate to,
                              Long developerId, Long sprintId, Format format) throws IOException {
        boolean asPdf = format == Format.PDF;
        byte[] bytes = asPdf ? pdf.render(model) : excel.render(model);
        return new ExportFile(baseName + (asPdf ? ".pdf" : ".xlsx"),
                asPdf ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                bytes, model.generatedAt(), from, to, developerId, sprintId);
    }

    private static String repositoryLabel(String repositoryName, boolean configured) {
        if (!configured) return "Not connected";
        return repositoryName == null ? "Connected" : repositoryName;
    }

    private static String developerName(List<GitActivityDtos.DeveloperActivityRow> rows,
                                        java.util.function.Predicate<GitActivityDtos.DeveloperActivityRow> match,
                                        String fallback) {
        return rows.stream().filter(match).map(GitActivityDtos.DeveloperActivityRow::name)
                .findFirst().orElse(fallback);
    }

    private static String safeName(String value) {
        String normalized = value == null ? "project" : value.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        return normalized.isBlank() ? "project" : normalized;
    }

    public enum Format { PDF, EXCEL }
    public record ExportFile(String fileName, String contentType, byte[] bytes, Instant generatedAt,
                             LocalDate from, LocalDate to, Long developerId, Long sprintId) { }
}
