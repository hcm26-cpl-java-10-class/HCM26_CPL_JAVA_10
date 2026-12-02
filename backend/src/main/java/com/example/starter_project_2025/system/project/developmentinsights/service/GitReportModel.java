package com.example.starter_project_2025.system.project.developmentinsights.service;

import com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos;
import java.time.Instant;
import java.util.List;

/** Render-ready snapshot of a development report, shared by the PDF and Excel renderers. */
record GitReportModel(String title,
                      Instant generatedAt,
                      List<Metric> scope,
                      List<Metric> kpis,
                      List<MetricGroup> groups,
                      GitActivityDtos.GitActivitySummary git,
                      GitActivityDtos.TaskTraceability trace,
                      TaskBreakdown tasks,
                      List<GitActivityDtos.DeveloperActivityRow> developers,
                      List<GitActivityDtos.ActivityTrendPoint> trend) {

    static final String COUNTING_NOTE = "Commits exclude merge commits, which are counted separately. "
            + "PRs opened counts PRs created in the range; PRs merged counts merges in the range, "
            + "so a PR opened earlier may count only as merged. "
            + "Violating commits count each non-merge commit once if any latest enabled rule result is a violation. "
            + "Commit pass rate = passed / (passed + violating) commits. Passing requires every enabled rule to pass; "
            + "merge commits and pending outcomes are excluded.";

    record Metric(String name, Object value) { }

    record MetricGroup(String title, List<Metric> metrics) { }

    record TaskBreakdown(long total, long todo, long inProgress, long review, long done) { }

    /** Developer label used in tables and charts; unmapped GitHub accounts are flagged inline. */
    static String developerLabel(GitActivityDtos.DeveloperActivityRow row) {
        String name = row.name() == null ? "Unknown contributor" : row.name();
        return row.unmapped() ? name + " (unmapped GitHub account)" : name;
    }

    /** Regular plus merge commits: the "Total commits" column the developer table is sorted by. */
    static long totalCommits(GitActivityDtos.DeveloperActivityRow row) {
        return DeveloperActivityOrder.totalCommits(row);
    }

    /** Same order as the report read model ({@link DeveloperActivityOrder}); re-applied so the file never depends on it. */
    static final java.util.Comparator<GitActivityDtos.DeveloperActivityRow> BY_TOTAL_COMMITS =
            DeveloperActivityOrder.BY_TOTAL_COMMITS;

    /** Commits linked to a task, out of every visible commit (regular and merge). */
    long linkedCommits() {
        return Math.max(0, git.totalCommits() + git.mergeCommits() - trace.unmappedCommits());
    }

    long tasksWithGitActivity() {
        return Math.max(0, tasks.total() - trace.tasksWithoutGitActivity());
    }
}
