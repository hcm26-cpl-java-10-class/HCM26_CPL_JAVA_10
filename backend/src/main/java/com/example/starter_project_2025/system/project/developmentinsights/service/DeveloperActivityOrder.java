package com.example.starter_project_2025.system.project.developmentinsights.service;

import com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos.DeveloperActivityRow;
import java.util.Comparator;

/**
 * WS-GH-03: the one order of developer rows, shared by the Contributors view, the report screen and the
 * PDF/Excel export: total commits (regular plus merge) descending; ties by PRs merged, then mapped members
 * before unmapped GitHub accounts, then name.
 */
public final class DeveloperActivityOrder {
    public enum Order { TOTAL_COMMITS, VIOLATING_COMMITS }
    public static final Comparator<DeveloperActivityRow> BY_TOTAL_COMMITS =
            Comparator.comparingLong(DeveloperActivityOrder::totalCommits).reversed()
                    .thenComparing(Comparator.comparingLong(DeveloperActivityRow::mergedPullRequests).reversed())
                    .thenComparing(DeveloperActivityRow::unmapped)
                    .thenComparing(DeveloperActivityRow::name, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));

    public static final Comparator<DeveloperActivityRow> BY_VIOLATING_COMMITS =
            Comparator.comparingLong(DeveloperActivityRow::violatingCommits).reversed().thenComparing(BY_TOTAL_COMMITS);

    public static Comparator<DeveloperActivityRow> comparator(Order order) {
        return order == Order.VIOLATING_COMMITS ? BY_VIOLATING_COMMITS : BY_TOTAL_COMMITS;
    }

    private DeveloperActivityOrder() { }

    public static long totalCommits(DeveloperActivityRow row) {
        return row.commits() + row.mergeCommits();
    }
}
