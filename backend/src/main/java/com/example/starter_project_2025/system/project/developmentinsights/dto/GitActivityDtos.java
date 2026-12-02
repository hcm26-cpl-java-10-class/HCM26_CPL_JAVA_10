package com.example.starter_project_2025.system.project.developmentinsights.dto;

import com.example.starter_project_2025.system.project.developmentinsights.domain.GitRepositoryStatus;
import com.example.starter_project_2025.system.project.developmentinsights.domain.GitSyncStatus;
import com.example.starter_project_2025.system.project.developmentinsights.domain.GitPullRequestReviewState;
import com.example.starter_project_2025.system.project.developmentinsights.domain.GitPullRequestState;
import com.example.starter_project_2025.system.project.developmentinsights.domain.TaskGitLinkSource;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.time.Instant;
import java.time.LocalDate;

public final class GitActivityDtos {
    private GitActivityDtos() { }

    public record RepositoryStatus(Long rootProjectId, boolean connected, String repositoryName,
                                   String repositoryUrl, GitRepositoryStatus status,
                                   GitSyncStatus syncStatus, Instant lastSyncedAt,
                                   boolean mockData) { }

    public record FilterProject(Long id, String name) { }

    public record FilterDeveloper(Long id, String name, String login) { }

    /**
     * A GitHub account that is not mapped to an LMS account yet. Every Git Activity tab filters it by
     * {@code contributorId}; {@code hasCommits} / {@code hasPullRequests} say which tabs it has activity in.
     */
    public record FilterContributor(Long id, String name, String login, boolean bot,
                                    boolean hasCommits, boolean hasPullRequests) { }

    public record FilterOptions(List<FilterProject> projects, List<FilterDeveloper> developers,
                                List<FilterContributor> contributors) { }

    public record PullRequestDeveloperBreakdown(Long developerId, Long contributorId,
                                                 String name, String login, boolean unmapped,
                                                 long total, long open, long merged,
                                                 long closedWithoutMerge) { }

    public record PullRequestAnalytics(long total, long open, long merged,
                                       long closedWithoutMerge, Double averageMergeHours,
                                       List<PullRequestDeveloperBreakdown> developers) { }

    public record ReviewedPullRequest(Long id, Integer number, String title, String state,
                                      Instant createdAt, Instant firstReviewAt, Double responseHours,
                                      String htmlUrl) { }

    public record ReviewerActivity(Long developerId, Long contributorId, String name, String login,
                                   long reviews, long approved, long changesRequested, long commented,
                                   List<ReviewedPullRequest> pullRequests) { }

    public record CodeReviewAnalytics(long totalReviews, long approved, long changesRequested,
                                      long commented, long reviewedPullRequests,
                                      Double averageFirstResponseHours, Double medianFirstResponseHours,
                                      List<ReviewerActivity> reviewers) { }

    public record DeveloperActivityRow(Long developerId, Long contributorId,
                                       String name, String login, boolean unmapped,
                                       boolean noActivity, long commits, long mergeCommits,
                                       long pullRequests, long mergedPullRequests, long activeDays,
                                       Instant lastActiveAt, long violatingCommits, long passedCommits) {
        public DeveloperActivityRow(Long developerId, Long contributorId, String name, String login, boolean unmapped,
                                    boolean noActivity, long commits, long mergeCommits, long pullRequests,
                                    long mergedPullRequests, long activeDays, Instant lastActiveAt, long violatingCommits) {
            this(developerId, contributorId, name, login, unmapped, noActivity, commits, mergeCommits,
                    pullRequests, mergedPullRequests, activeDays, lastActiveAt, violatingCommits, 0);
        }

        public DeveloperActivityRow(Long developerId, Long contributorId, String name, String login, boolean unmapped,
                                    boolean noActivity, long commits, long mergeCommits, long pullRequests,
                                    long mergedPullRequests, long activeDays, Instant lastActiveAt) {
            this(developerId, contributorId, name, login, unmapped, noActivity, commits, mergeCommits,
                    pullRequests, mergedPullRequests, activeDays, lastActiveAt, 0, 0);
        }

        @JsonProperty("evaluatedCommits")
        public long evaluatedCommits() { return passedCommits + violatingCommits; }

        @JsonProperty("commitPassRate")
        public Double commitPassRate() {
            return evaluatedCommits() == 0 ? null : Math.round(10000.0 * passedCommits / evaluatedCommits()) / 100.0;
        }
    }

    public record DeveloperActivity(List<DeveloperActivityRow> developers,
                                    long totalCommits, long mergeCommits, long totalPullRequests,
                                    long mergedPullRequests) { }

    public record SprintOption(Long id, Long projectId, String name,
                               java.time.LocalDateTime startDate,
                               java.time.LocalDateTime endDate) { }

    public record ReportOptions(List<FilterProject> projects, List<SprintOption> sprints,
                                List<FilterDeveloper> developers, List<FilterContributor> contributors) { }

    /** {@code totalCommits} counts regular (non-merge) commits; merge commits are reported separately. */
    public record GitActivitySummary(long totalCommits, long mergeCommits, long totalPullRequests,
                                     long mergedPullRequests, long openPullRequests,
                                     long closedWithoutMergePullRequests) { }

    /** One bucket (day, ISO week or month) of the report commit trend. */
    public record ActivityTrendPoint(String label, java.time.LocalDate startDate,
                                     long commits, long mergeCommits) { }

    public record SprintOverview(Long sprintId, String name, java.time.LocalDateTime startDate,
                                 java.time.LocalDateTime endDate, long totalTasks,
                                 long todoTasks, long inProgressTasks, long reviewTasks,
                                 long doneTasks, long unfinishedTasks) { }

    public record TaskTraceability(long tasksWithCommits, long tasksWithPullRequests,
                                   long tasksWithoutGitActivity, long unmappedCommits,
                                   long unmappedPullRequests) { }

    public record SprintDevelopmentReport(SprintOverview sprintOverview,
                                          GitActivitySummary gitActivity,
                                          TaskTraceability taskTraceability,
                                          List<DeveloperActivityRow> developerActivity,
                                          List<ActivityTrendPoint> activityTrend,
                                          boolean repositoryConfigured,
                                          boolean mockData) { }

    public record ProjectDevelopmentReport(Long rootProjectId, Long projectId,
                                           String projectName, String repositoryName,
                                           String repositoryUrl, boolean repositoryConfigured,
                                           boolean mockData, long totalTasks,
                                           long todoTasks, long inProgressTasks,
                                           long reviewTasks, long doneTasks,
                                           GitActivitySummary gitActivity,
                                           TaskTraceability taskTraceability,
                                           List<DeveloperActivityRow> developerActivity,
                                           List<ActivityTrendPoint> activityTrend) { }

    public record TaskContext(Long taskId, Long projectId, String projectName, String title, String status) { }

    public record TaskLink(Long taskId, Long projectId, String title, TaskGitLinkSource source) { }

    public record CommitItem(Long id, String sha, String shortSha, String message,
                             String authorName, String authorLogin, Instant committedAt,
                             String branch, String htmlUrl, List<TaskLink> tasks) { }

    /** WS-GH-03: latest saved result of one enabled development rule for a commit. */
    public record CommitRuleResult(
            com.example.starter_project_2025.system.project.developmentinsights.domain.GitDevelopmentRuleType type,
            int ruleVersion,
            com.example.starter_project_2025.system.project.developmentinsights.domain.GitCommitValidationStatus status,
            String reason, String details, Instant evaluatedAt) { }

    /**
     * WS-GH-03: a synchronized commit opened from the GitHub tab: its details, linked tasks and rule results.
     * {@code validations} is empty for a merge commit (never evaluated) or while no rule is enabled.
     */
    public record SourceCommitDetails(CommitDetails commit, boolean mergeCommit, boolean rulesEnabled,
                                      List<CommitRuleResult> validations) { }

    public record CommitDetails(Long id, String sha, String message, String authorName,
                                String authorLogin, Instant committedAt, String branch,
                                String htmlUrl, String repositoryName, String repositoryUrl,
                                List<TaskLink> tasks) { }

    public record PullRequestReview(Long id, Long externalId, String reviewerName, String reviewerLogin,
                                    GitPullRequestReviewState state, Instant submittedAt,
                                    boolean selfReview) { }

    public record PullRequestItem(Long id, Integer number, String title, String authorName,
                                  String authorLogin, GitPullRequestState state, boolean draft,
                                  Instant createdAt, Instant mergedAt, String htmlUrl,
                                  List<TaskLink> tasks) { }

    public record PullRequestDetails(Long id, Integer number, String title, String body,
                                     String authorName, String authorLogin, String sourceBranch,
                                     String targetBranch, GitPullRequestState state, boolean draft,
                                     Instant createdAt, Instant mergedAt, Instant closedAt,
                                     String htmlUrl, String repositoryName, List<TaskLink> tasks,
                                     List<PullRequestReview> reviews) { }
}
