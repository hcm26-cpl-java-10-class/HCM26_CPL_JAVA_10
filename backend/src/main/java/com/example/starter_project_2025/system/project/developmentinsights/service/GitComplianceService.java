package com.example.starter_project_2025.system.project.developmentinsights.service;

import com.example.starter_project_2025.system.project.developmentinsights.domain.GitCommit;
import com.example.starter_project_2025.system.project.developmentinsights.domain.GitCommitValidationResult;
import com.example.starter_project_2025.system.project.developmentinsights.domain.GitCommitValidationStatus;
import com.example.starter_project_2025.system.project.developmentinsights.domain.GitDevelopmentRuleType;
import com.example.starter_project_2025.system.project.developmentinsights.domain.GitDevelopmentRule;
import com.example.starter_project_2025.system.project.developmentinsights.repository.GitDevelopmentRuleRepository;
import com.example.starter_project_2025.system.project.developmentinsights.repository.GitCommitRepository;
import com.example.starter_project_2025.system.project.developmentinsights.repository.GitCommitValidationResultRepository;
import com.example.starter_project_2025.system.project.developmentinsights.repository.GitRepositoryRepository;
import com.example.starter_project_2025.system.project.developmentinsights.repository.TaskGitLinkRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

/** Latest-per-commit compliance read model, scoped through the existing Workspace Project access. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class GitComplianceService {
    private static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final GitActivityScopeService scopes;
    private final GitRepositoryRepository repositories;
    private final GitCommitRepository commits;
    private final GitCommitValidationResultRepository results;
    private final TaskGitLinkRepository links;
    private final GitDevelopmentRuleRepository rules;

    public boolean hasEnabledRule(Long workspaceId) {
        GitActivityScope scope = scopes.require(workspaceId);
        return latestRules(scope.rootProjectId()).values().stream().anyMatch(GitDevelopmentRule::isEnabled);
    }

    public ComplianceReport report(Long workspaceId, Long developerId, GitDevelopmentRuleType ruleType,
                                   GitCommitValidationStatus status, LocalDate from, LocalDate to,
                                   String search, boolean failedOnly, int page, int size) {
        return report(workspaceId, developerId, null, ruleType, status, from, to, search, failedOnly, page, size);
    }

    /** {@code contributorId} selects a commit author whose GitHub account is not mapped to an LMS account. */
    public ComplianceReport report(Long workspaceId, Long developerId, Long contributorId,
                                   GitDevelopmentRuleType ruleType, GitCommitValidationStatus status,
                                   LocalDate from, LocalDate to, String search, boolean failedOnly,
                                   int page, int size) {
        return report(workspaceId, developerId, contributorId, ruleType, status, from, to, search, failedOnly,
                page, size, Order.LATEST);
    }

    public ComplianceReport report(Long workspaceId, Long developerId, Long contributorId,
                                   GitDevelopmentRuleType ruleType, GitCommitValidationStatus status,
                                   LocalDate from, LocalDate to, String search, boolean failedOnly,
                                   int page, int size, Order order) {
        if (developerId != null && contributorId != null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Choose a developer or contributor filter, not both");
        }
        if (page < 0 || size < 1 || size > 100) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid page or page size");
        if (from != null && to != null && from.isAfter(to)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Start date must not be after end date");
        GitActivityScope scope = scopes.require(workspaceId);
        Set<GitDevelopmentRuleType> enabledTypes = latestRules(scope.rootProjectId()).values().stream()
                .filter(GitDevelopmentRule::isEnabled).map(GitDevelopmentRule::getType).collect(Collectors.toSet());
        var rootRepositories = repositories.findAllByRootProject_IdOrderByIdAsc(scope.rootProjectId());
        boolean hasRealRepository = rootRepositories.stream().anyMatch(repo -> !repo.isMockData());
        Set<Long> repositoryIds = rootRepositories.stream()
                .filter(repo -> !repo.isMockData() || !hasRealRepository)
                .map(repo -> repo.getId()).collect(Collectors.toSet());
        List<GitCommit> source = repositoryIds.isEmpty() ? List.of()
                : commits.findAllByRepository_IdInOrderByCommittedAtAscIdAsc(repositoryIds);
        List<ComplianceRow> visible = new ArrayList<>();
        String query = search == null || search.isBlank() ? null : search.trim().toLowerCase(java.util.Locale.ROOT);
        Instant fromTime = from == null ? null : from.atStartOfDay(BUSINESS_ZONE).toInstant();
        Instant untilTime = to == null ? null : to.plusDays(1).atStartOfDay(BUSINESS_ZONE).toInstant();
        for (GitCommit commit : source) {
            // Merge commits are not evaluated by development rules, so they never appear in compliance.
            if (commit.isMergeCommit()) continue;
            List<Long> taskProjectIds = links.findAllByCommit_IdOrderByTask_IdAsc(commit.getId()).stream()
                    .map(link -> link.getTask().getProjectId()).filter(Objects::nonNull).distinct().toList();
            boolean hasAnyLink = !taskProjectIds.isEmpty();
            boolean inScope = scope.rootScope() || taskProjectIds.stream().anyMatch(scope.projectIds()::contains)
                    || (!hasAnyLink && commit.getAuthorContributor() != null
                    && scope.contributorIds().contains(commit.getAuthorContributor().getId()));
            if (!inScope || commit.getAuthorContributor() == null && developerId != null) continue;
            if (developerId != null && (commit.getAuthorContributor().getUser() == null
                    || !Objects.equals(commit.getAuthorContributor().getUser().getId(), developerId))) continue;
            if (contributorId != null && (commit.getAuthorContributor() == null
                    || !Objects.equals(commit.getAuthorContributor().getId(), contributorId))) continue;
            if (fromTime != null && commit.getCommittedAt().isBefore(fromTime)) continue;
            if (untilTime != null && !commit.getCommittedAt().isBefore(untilTime)) continue;
            if (query != null && !commit.getMessage().toLowerCase(java.util.Locale.ROOT).contains(query)
                    && !commit.getSha().toLowerCase(java.util.Locale.ROOT).contains(query)
                    && !(commit.getAuthorContributor() == null ? "unknown contributor" : commit.getAuthorContributor().label())
                    .toLowerCase(java.util.Locale.ROOT).contains(query)) continue;

            Map<GitDevelopmentRuleType, GitCommitValidationResult> latest = new java.util.EnumMap<>(GitDevelopmentRuleType.class);
            for (GitCommitValidationResult result : results.findAllByCommit_IdOrderByEvaluatedAtDescIdDesc(commit.getId())) {
                latest.putIfAbsent(result.getType(), result);
            }
            List<GitCommitValidationResult> selected = latest.values().stream()
                    .filter(result -> enabledTypes.contains(result.getType()))
                    .filter(result -> ruleType == null || result.getType() == ruleType)
                    .filter(result -> status == null || result.getStatus() == status)
                    .filter(result -> !failedOnly || isViolation(result.getStatus())).toList();
            for (GitCommitValidationResult result : selected) {
                visible.add(new ComplianceRow(commit.getId(), commit.getSha(), commit.getMessage(),
                        commit.getAuthorContributor() == null ? "Unknown contributor" : commit.getAuthorContributor().label(),
                        commit.getAuthorContributor() == null || commit.getAuthorContributor().getUser() == null
                        ? null : commit.getAuthorContributor().getUser().getId(), commit.getCommittedAt(),
                        result.getType(), result.getRuleVersion(), result.getStatus(), result.getReason(),
                        visibleDetails(result, scope), result.getEvaluatedAt(),
                        commit.getAuthorContributor() == null ? null : commit.getAuthorContributor().getId(), 0));
            }
        }
        // Rank against the entire permitted, filtered result set, before taking a page.
        Map<String, Set<Long>> violationsByAuthor = new HashMap<>();
        visible.stream().filter(row -> isViolation(row.status())).forEach(row ->
                violationsByAuthor.computeIfAbsent(authorKey(row), ignored -> new HashSet<>()).add(row.commitId()));
        visible.replaceAll(row -> row.withViolatingCommits(violationsByAuthor.getOrDefault(authorKey(row), Set.of()).size()));
        Comparator<ComplianceRow> latest = Comparator.comparing(ComplianceRow::evaluatedAt, Comparator.reverseOrder())
                .thenComparing(ComplianceRow::commitId, Comparator.reverseOrder());
        visible.sort(order == Order.VIOLATING_COMMITS
                ? Comparator.comparingLong(ComplianceRow::violatingCommits).reversed()
                    .thenComparing(ComplianceRow::developerName, String.CASE_INSENSITIVE_ORDER)
                    .thenComparing(GitComplianceService::authorKey).thenComparing(latest)
                : latest);
        long evaluatedCommits = visible.stream().map(ComplianceRow::commitId).distinct().count();
        Map<GitDevelopmentRuleType, RuleSummary> summary = new java.util.EnumMap<>(GitDevelopmentRuleType.class);
        for (GitDevelopmentRuleType type : GitDevelopmentRuleType.values()) {
            List<ComplianceRow> rows = visible.stream().filter(row -> row.ruleType() == type).toList();
            summary.put(type, new RuleSummary(rows.size(), count(rows, GitCommitValidationStatus.PASSED),
                    count(rows, GitCommitValidationStatus.FAILED), count(rows, GitCommitValidationStatus.MISSING),
                    count(rows, GitCommitValidationStatus.INVALID), count(rows, GitCommitValidationStatus.OUTSIDE_PROJECT)));
        }
        List<ComplianceRow> violations = visible.stream().filter(row -> isViolation(row.status())).toList();
        int start = Math.min(page * size, visible.size());
        int end = Math.min(start + size, visible.size());
        return new ComplianceReport(evaluatedCommits, summary,
                new PageImpl<>(visible.subList(start, end), PageRequest.of(page, size), visible.size()),
                violations.stream().map(ComplianceRow::commitId).distinct().count());
    }

    /** Report callers pass only commits already authorized and filtered by their report window. */
    public Set<Long> violatingCommitIds(Long rootId, List<GitCommit> visibleCommits) {
        return commitOutcomes(rootId, visibleCommits).violatingCommitIds();
    }

    /** A known failure is decisive; passing requires PASSED for every enabled rule. Pending results are not passes. */
    public CommitOutcomes commitOutcomes(Long rootId, List<GitCommit> visibleCommits) {
        Set<Long> ids = visibleCommits.stream().filter(commit -> !commit.isMergeCommit()).map(GitCommit::getId)
                .filter(Objects::nonNull).collect(Collectors.toSet());
        Set<GitDevelopmentRuleType> enabled = latestRules(rootId).values().stream()
                .filter(GitDevelopmentRule::isEnabled).map(GitDevelopmentRule::getType).collect(Collectors.toSet());
        if (ids.isEmpty() || enabled.isEmpty()) return new CommitOutcomes(Set.of(), Set.of());
        Map<ResultKey, GitCommitValidationResult> latest = new HashMap<>();
        results.findAllByCommit_IdInOrderByEvaluatedAtDescIdDesc(ids).stream()
                .filter(result -> ids.contains(result.getCommit().getId()) && enabled.contains(result.getType()))
                .forEach(result -> latest.putIfAbsent(new ResultKey(result.getCommit().getId(), result.getType()), result));
        Set<Long> violating = latest.values().stream().filter(result -> isViolation(result.getStatus()))
                .map(result -> result.getCommit().getId()).collect(Collectors.toSet());
        Set<Long> passed = ids.stream().filter(id -> enabled.stream().allMatch(type -> {
            var result = latest.get(new ResultKey(id, type));
            return result != null && result.getStatus() == GitCommitValidationStatus.PASSED;
        })).collect(Collectors.toSet());
        return new CommitOutcomes(violating, passed);
    }

    public record CommitOutcomes(Set<Long> violatingCommitIds, Set<Long> passedCommitIds) { }

    private static String authorKey(ComplianceRow row) {
        return row.developerId() != null ? "user:" + row.developerId()
                : row.contributorId() != null ? "contributor:" + row.contributorId() : "unknown";
    }

    private record ResultKey(Long commitId, GitDevelopmentRuleType type) { }

    public enum Order { LATEST, VIOLATING_COMMITS }

    /**
     * WS-GH-03: latest result of each enabled rule for one commit of the Workspace (the caller checked it is
     * visible). Merge commits are never evaluated, so they have none.
     */
    public com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos.SourceCommitDetails
    commitResults(Long workspaceId,
                  com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos.CommitDetails details) {
        GitActivityScope scope = scopes.require(workspaceId);
        Set<GitDevelopmentRuleType> enabledTypes = latestRules(scope.rootProjectId()).values().stream()
                .filter(GitDevelopmentRule::isEnabled).map(GitDevelopmentRule::getType).collect(Collectors.toSet());
        GitCommit commit = commits.findById(details.id()).orElse(null);
        boolean merge = commit != null && commit.isMergeCommit();
        if (commit == null || merge || enabledTypes.isEmpty()) {
            return new com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos
                    .SourceCommitDetails(details, merge, !enabledTypes.isEmpty(), List.of());
        }
        Map<GitDevelopmentRuleType, GitCommitValidationResult> latest = new java.util.EnumMap<>(GitDevelopmentRuleType.class);
        for (GitCommitValidationResult result : results.findAllByCommit_IdOrderByEvaluatedAtDescIdDesc(commit.getId())) {
            latest.putIfAbsent(result.getType(), result);
        }
        var rows = latest.values().stream()
                .filter(result -> enabledTypes.contains(result.getType()))
                .map(result -> new com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos
                        .CommitRuleResult(result.getType(), result.getRuleVersion(), result.getStatus(), result.getReason(),
                        visibleDetails(result, scope), result.getEvaluatedAt()))
                .toList();
        return new com.example.starter_project_2025.system.project.developmentinsights.dto.GitActivityDtos
                .SourceCommitDetails(details, false, true, rows);
    }

    private static boolean isViolation(GitCommitValidationStatus status) {
        return status != null && status.isViolation();
    }

    private static String visibleDetails(GitCommitValidationResult result, GitActivityScope scope) {
        String details = result.getDetails();
        if (details == null || details.isBlank() || result.getType() != GitDevelopmentRuleType.TASK_ID) return details;
        if (!scope.canReadTasks()) return null;
        return details.lines().filter(line -> {
            java.util.regex.Matcher project = java.util.regex.Pattern.compile("project_id=(\\d+)").matcher(line);
            return !project.find() || scope.projectIds().contains(Long.parseLong(project.group(1)));
        }).collect(Collectors.joining("\n"));
    }

    private Map<GitDevelopmentRuleType, GitDevelopmentRule> latestRules(Long rootId) {
        Map<GitDevelopmentRuleType, GitDevelopmentRule> latest = new java.util.EnumMap<>(GitDevelopmentRuleType.class);
        rules.findAllByRootProject_IdOrderByTypeAscVersionDesc(rootId)
                .forEach(rule -> latest.putIfAbsent(rule.getType(), rule));
        return latest;
    }

    private static long count(List<ComplianceRow> rows, GitCommitValidationStatus status) {
        return rows.stream().filter(row -> row.status() == status).count();
    }

    public record RuleSummary(long evaluated, long passed, long failed, long missing, long invalid, long outsideProject) { }
    public record ComplianceRow(Long commitId, String sha, String message, String developerName, Long developerId,
                                Instant committedAt, GitDevelopmentRuleType ruleType, int ruleVersion,
                                GitCommitValidationStatus status, String reason, String details, Instant evaluatedAt,
                                Long contributorId, long violatingCommits) {
        ComplianceRow withViolatingCommits(long count) {
            return new ComplianceRow(commitId, sha, message, developerName, developerId, committedAt, ruleType,
                    ruleVersion, status, reason, details, evaluatedAt, contributorId, count);
        }
    }
    public record ComplianceReport(long evaluatedCommits, Map<GitDevelopmentRuleType, RuleSummary> byRule,
                                   Page<ComplianceRow> results, long violationCount) { }
}
