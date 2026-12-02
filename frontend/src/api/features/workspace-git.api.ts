import api from "@/api/axios";

export interface WorkspaceGitConfig {
  workspaceId: number;
  configured: boolean;
  repositoryUrl: string | null;
  repositoryWebUrl: string | null;
  provider: string | null;
  defaultBranch: string | null;
  version: number;
  updatedAt: string | null;
  updatedBy: string | null;
  canEdit: boolean;
  canUnlink: boolean;
}
export interface WorkspaceGitInput {
  version: number;
  repositoryUrl: string;
  defaultBranch: string;
  repositoryWebUrl?: string;
}

export interface GitActivityStatus {
  rootProjectId: number;
  connected: boolean;
  repositoryName: string | null;
  repositoryUrl: string | null;
  status: "ACTIVE" | "DISCONNECTED" | "ERROR" | "INACTIVE" | null;
  syncStatus: "NOT_SYNCED" | "SYNCING" | "READY" | "PARTIAL" | "ERROR" | null;
  lastSyncedAt: string | null;
  mockData: boolean;
}

export interface GitActivityFilterOptions {
  projects: Array<{ id: number; name: string }>;
  developers: Array<{ id: number; name: string; login: string }>;
  contributors: GitFilterContributor[];
}

/** A GitHub account not mapped to an LMS account yet; every Git Activity tab filters it by `contributorId`. */
export interface GitFilterContributor {
  id: number;
  name: string;
  login: string | null;
  bot: boolean;
  hasCommits: boolean;
  hasPullRequests: boolean;
}

export type GitPullRequestState = "OPEN" | "CLOSED" | "MERGED";
export type GitPullRequestReviewState = "APPROVED" | "CHANGES_REQUESTED" | "COMMENTED" | "DISMISSED";

export interface GitPullRequestReview {
  id: number;
  externalId: number;
  reviewerName: string;
  reviewerLogin: string | null;
  state: GitPullRequestReviewState;
  submittedAt: string | null;
  selfReview: boolean;
}

export interface GitPullRequestItem {
  id: number;
  number: number;
  title: string;
  authorName: string;
  authorLogin: string | null;
  state: GitPullRequestState;
  draft: boolean;
  createdAt: string;
  mergedAt: string | null;
  htmlUrl: string | null;
  tasks: GitTaskLink[];
}

export interface GitPullRequestDetails extends GitPullRequestItem {
  body: string | null;
  sourceBranch: string;
  targetBranch: string;
  closedAt: string | null;
  repositoryName: string;
  reviews: GitPullRequestReview[];
}

export interface GitTaskLink {
  taskId: number;
  projectId: number;
  title: string;
  source: "AUTO" | "MANUAL";
}

export interface GitTaskContext {
  taskId: number;
  projectId: number;
  projectName: string | null;
  title: string;
  status: string | null;
}

export interface GitCommitItem {
  id: number;
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  authorLogin: string | null;
  committedAt: string;
  branch: string | null;
  htmlUrl: string | null;
  tasks: GitTaskLink[];
}

export interface GitCommitDetails extends Omit<GitCommitItem, "shortSha"> {
  repositoryName: string;
  repositoryUrl: string;
}

/** WS-GH-03: latest saved result of one enabled development rule for a commit. */
export interface GitCommitRuleResult {
  type: GitDevelopmentRuleType;
  ruleVersion: number;
  status: GitCommitValidationStatus;
  reason: string;
  details: string | null;
  evaluatedAt: string;
}

/** WS-GH-03: a commit of the GitHub tab with its linked tasks and rule results (none for a merge commit). */
export interface GitSourceCommitDetails {
  commit: GitCommitDetails;
  /** Merge commits are never checked by development rules. */
  mergeCommit: boolean;
  rulesEnabled: boolean;
  validations: GitCommitRuleResult[];
}

/** WS-GH-03: one synchronized repository (`git_repositories.id`, the GitHub tab's `repo`). */
type SourceRepositoryFilter = { sourceRepositoryId?: number };

export interface GitCommitQuery {
  search?: string;
  sort?: "newest" | "oldest";
  page?: number;
  size?: number;
  projectId?: number;
  taskId?: number;
  developerId?: number;
  contributorId?: number;
  branch?: string;
  unmappedOnly?: boolean;
  includeBots?: boolean;
  includeMergeCommits?: boolean;
  from?: string;
  to?: string;
}

export interface GitPullRequestAnalytics {
  total: number;
  open: number;
  merged: number;
  closedWithoutMerge: number;
  averageMergeHours: number | null;
  developers: Array<{
    developerId: number | null;
    contributorId: number | null;
    name: string;
    login: string | null;
    unmapped: boolean;
    total: number;
    open: number;
    merged: number;
    closedWithoutMerge: number;
  }>;
}

export interface GitCodeReviewAnalytics {
  totalReviews: number;
  approved: number;
  changesRequested: number;
  commented: number;
  reviewedPullRequests: number;
  averageFirstResponseHours: number | null;
  medianFirstResponseHours: number | null;
  reviewers: Array<{
    developerId: number | null;
    contributorId: number;
    name: string;
    login: string | null;
    reviews: number;
    approved: number;
    changesRequested: number;
    commented: number;
    pullRequests: Array<{
      id: number;
      number: number;
      title: string;
      state: string;
      createdAt: string;
      firstReviewAt: string | null;
      responseHours: number | null;
      htmlUrl: string | null;
    }>;
  }>;
}

export type GitDeveloperOrder = "TOTAL_COMMITS" | "VIOLATING_COMMITS";
export type GitComplianceOrder = "LATEST" | "VIOLATING_COMMITS";

export interface GitDeveloperActivityRow {
  developerId: number | null;
  contributorId: number | null;
  name: string;
  login: string | null;
  unmapped: boolean;
  noActivity: boolean;
  /** Regular (non-merge) commits. */
  commits: number;
  mergeCommits: number;
  pullRequests: number;
  mergedPullRequests: number;
  activeDays: number;
  lastActiveAt: string | null;
  /** Distinct non-merge commits with any latest enabled rule violation. */
  violatingCommits?: number;
  passedCommits?: number;
  evaluatedCommits?: number;
  /** Percentage of passed / (passed + violating) non-merge commits; null when none have a known outcome. */
  commitPassRate?: number | null;
}

export interface GitDeveloperActivity {
  developers: GitDeveloperActivityRow[];
  totalCommits: number;
  mergeCommits: number;
  totalPullRequests: number;
  mergedPullRequests: number;
}

export interface GitReportOptions {
  projects: Array<{ id: number; name: string }>;
  sprints: Array<{ id: number; projectId: number; name: string; startDate: string | null; endDate: string | null }>;
  developers: Array<{ id: number; name: string; login: string | null }>;
  contributors: GitFilterContributor[];
}

export interface GitActivitySummary {
  /** Regular (non-merge) commits; merge commits are counted in mergeCommits. */
  totalCommits: number;
  mergeCommits: number;
  totalPullRequests: number;
  mergedPullRequests: number;
  openPullRequests: number;
  closedWithoutMergePullRequests: number;
}

export interface GitActivityTrendPoint {
  label: string;
  startDate: string;
  commits: number;
  mergeCommits: number;
}

export interface GitTaskTraceability {
  tasksWithCommits: number;
  tasksWithPullRequests: number;
  tasksWithoutGitActivity: number;
  unmappedCommits: number;
  unmappedPullRequests: number;
}

export interface GitSprintDevelopmentReport {
  sprintOverview: {
    sprintId: number;
    name: string;
    startDate: string | null;
    endDate: string | null;
    totalTasks: number;
    todoTasks: number;
    inProgressTasks: number;
    reviewTasks: number;
    doneTasks: number;
    unfinishedTasks: number;
  };
  gitActivity: GitActivitySummary;
  taskTraceability: GitTaskTraceability;
  developerActivity: GitDeveloperActivityRow[];
  activityTrend: GitActivityTrendPoint[];
  repositoryConfigured: boolean;
  mockData: boolean;
}

export interface GitProjectDevelopmentReport {
  rootProjectId: number;
  projectId: number | null;
  projectName: string | null;
  repositoryName: string | null;
  repositoryUrl: string | null;
  repositoryConfigured: boolean;
  mockData: boolean;
  totalTasks: number;
  todoTasks: number;
  inProgressTasks: number;
  reviewTasks: number;
  doneTasks: number;
  gitActivity: GitActivitySummary;
  taskTraceability: GitTaskTraceability;
  developerActivity: GitDeveloperActivityRow[];
  activityTrend: GitActivityTrendPoint[];
}

export type GitDevelopmentRuleType = "CONVENTIONAL_COMMIT" | "TASK_ID";
export interface GitDevelopmentRule {
  type: GitDevelopmentRuleType;
  enabled: boolean;
  version: number;
  allowedCommitTypes: string[];
  scopeRequired: boolean;
  taskKeyPattern: string;
  defaultTaskKeyPattern: string;
  taskKeyExample: string;
  canManage: boolean;
  updatedAt: string | null;
}
export type GitCommitValidationStatus = "PASSED" | "FAILED" | "MISSING" | "INVALID" | "OUTSIDE_PROJECT" | "NOT_EVALUATED";
export interface GitComplianceReport {
  evaluatedCommits: number;
  byRule: Record<GitDevelopmentRuleType, {
    evaluated: number; passed: number; failed: number; missing: number; invalid: number; outsideProject: number;
  }>;
  results: ApiPage<{
    commitId: number; sha: string; message: string; developerName: string; developerId: number | null;
    committedAt: string; ruleType: GitDevelopmentRuleType; ruleVersion: number; status: GitCommitValidationStatus;
    reason: string; details: string | null; evaluatedAt: string; contributorId?: number | null; violatingCommits?: number;
  }>;
  violationCount: number;
}

export type GitUnmappedActivityType = "COMMIT" | "PULL_REQUEST" | "ALL";
export interface GitUnmappedActivity {
  type: Exclude<GitUnmappedActivityType, "ALL">;
  id: number;
  number: number | null;
  sha: string | null;
  title: string;
  authorName: string;
  authorLogin: string | null;
  state: string | null;
  reason: string;
  occurredAt: string;
  htmlUrl: string | null;
}
export interface GitUnmappedActivitiesPage {
  activities: ApiPage<GitUnmappedActivity>;
  canManage: boolean;
}
export interface GitUnmappedTaskOption {
  id: number;
  projectId: number;
  projectName: string | null;
  title: string;
}

export interface ApiPage<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export const workspaceGitApi = {
  get: async (id: number, signal?: AbortSignal) =>
    (await api.get<WorkspaceGitConfig>(`/workspaces/${id}/git-config`, { signal })).data,
  save: async (id: number, input: WorkspaceGitInput) =>
    (await api.put<WorkspaceGitConfig>(`/workspaces/${id}/git-config`, input)).data,
  unlink: async (id: number, version: number) =>
    (await api.delete<WorkspaceGitConfig>(`/workspaces/${id}/git-config`, { params: { version } })).data,
  activityStatus: async (id: number, signal?: AbortSignal) =>
    (await api.get<GitActivityStatus>(`/workspaces/${id}/git-activity/status`, { signal })).data,
  taskContext: async (id: number, taskId: number, signal?: AbortSignal) =>
    (await api.get<GitTaskContext>(`/workspaces/${id}/git-activity/tasks/${taskId}`, { signal })).data,
  activityFilters: async (id: number, projectId?: number, signal?: AbortSignal) =>
    (await api.get<GitActivityFilterOptions>(`/workspaces/${id}/git-activity/filters`, {
      params: { projectId }, signal,
    })).data,
  commits: async (id: number, query: GitCommitQuery, signal?: AbortSignal) =>
    (await api.get<ApiPage<GitCommitItem>>(`/workspaces/${id}/git-activity/commits`, { params: query, signal })).data,
  pullRequestAnalytics: async (id: number, query: Pick<GitCommitQuery, "projectId" | "taskId" | "developerId" | "contributorId" | "from" | "to"> & SourceRepositoryFilter,
    signal?: AbortSignal) =>
    (await api.get<GitPullRequestAnalytics>(`/workspaces/${id}/git-activity/analytics/pull-requests`, {
      params: query, signal,
    })).data,
  codeReviewAnalytics: async (id: number, query: Pick<GitCommitQuery, "projectId" | "developerId" | "contributorId" | "from" | "to"> & SourceRepositoryFilter,
    signal?: AbortSignal) =>
    (await api.get<GitCodeReviewAnalytics>(`/workspaces/${id}/git-activity/analytics/reviews`, {
      params: query, signal,
    })).data,
  developerActivity: async (id: number, query: Pick<GitCommitQuery, "projectId" | "developerId" | "contributorId" | "from" | "to"> & SourceRepositoryFilter,
    signal?: AbortSignal) =>
    (await api.get<GitDeveloperActivity>(`/workspaces/${id}/git-activity/analytics/developers`, {
      params: query, signal,
    })).data,
  reportOptions: async (id: number, projectId?: number, signal?: AbortSignal) =>
    (await api.get<GitReportOptions>(`/workspaces/${id}/git-activity/reports/options`, {
      params: { projectId }, signal,
    })).data,
  sprintDevelopmentReport: async (id: number, sprintId: number, signal?: AbortSignal) =>
    (await api.get<GitSprintDevelopmentReport>(`/workspaces/${id}/git-activity/reports/sprints/${sprintId}`, { signal })).data,
  projectDevelopmentReport: async (id: number, query: Pick<GitCommitQuery, "projectId" | "developerId" | "contributorId" | "from" | "to"> & { sprintId?: number },
    signal?: AbortSignal) =>
    (await api.get<GitProjectDevelopmentReport>(`/workspaces/${id}/git-activity/reports/project`, {
      params: query, signal,
    })).data,
  exportProjectDevelopmentReport: async (id: number, query: Pick<GitCommitQuery, "projectId" | "developerId" | "contributorId" | "from" | "to"> & {
    sprintId?: number; format: "PDF" | "EXCEL"; developerSort?: GitDeveloperOrder;
  }) => api.get<Blob>(`/workspaces/${id}/git-activity/reports/export/project`, {
    params: query, responseType: "blob",
  }),
  exportSprintDevelopmentReport: async (id: number, sprintId: number, format: "PDF" | "EXCEL", developerSort?: GitDeveloperOrder) =>
    api.get<Blob>(`/workspaces/${id}/git-activity/reports/export/sprints/${sprintId}`, {
      params: { format, developerSort }, responseType: "blob",
    }),
  developmentRules: async (id: number, signal?: AbortSignal) =>
    (await api.get<GitDevelopmentRule[]>(`/workspaces/${id}/git-activity/rules`, { signal })).data,
  saveDevelopmentRule: async (id: number, rule: Pick<GitDevelopmentRule,
    "type" | "enabled" | "allowedCommitTypes" | "scopeRequired" | "taskKeyPattern">) =>
    (await api.put<GitDevelopmentRule>(`/workspaces/${id}/git-activity/rules`, rule)).data,
  validateAvailableGitCommits: async (id: number) =>
    (await api.post<Array<{ id: number; commitId: number; type: GitDevelopmentRuleType; ruleVersion: number;
      status: string; reason: string; details: string; evaluatedAt: string }>>(
      `/workspaces/${id}/git-activity/rules/validate`, undefined, { headers: { "Idempotency-Key": crypto.randomUUID() } })).data,
  complianceReport: async (id: number, query: {
    developerId?: number; contributorId?: number; ruleType?: GitDevelopmentRuleType; status?: GitCommitValidationStatus;
    from?: string; to?: string; search?: string; failedOnly?: boolean; page?: number; size?: number; sort?: GitComplianceOrder;
  }, signal?: AbortSignal) =>
    (await api.get<GitComplianceReport>(`/workspaces/${id}/git-activity/rules/compliance`, { params: query, signal })).data,
  unmappedActivities: async (id: number, query: {
    type?: GitUnmappedActivityType; from?: string; to?: string; search?: string; page?: number; size?: number;
  }, signal?: AbortSignal) =>
    (await api.get<GitUnmappedActivitiesPage>(`/workspaces/${id}/git-activity/unmapped`, { params: query, signal })).data,
  unmappedTaskOptions: async (id: number, projectId?: number, search?: string, signal?: AbortSignal) =>
    (await api.get<{ tasks: GitUnmappedTaskOption[] }>(`/workspaces/${id}/git-activity/unmapped/tasks`, {
      params: { projectId, search }, signal,
    })).data,
  linkUnmappedActivity: async (id: number, input: {
    type: Exclude<GitUnmappedActivityType, "ALL">; activityId: number; taskId: number;
  }) => (await api.post(`/workspaces/${id}/git-activity/unmapped/links`, input)).data,
  pullRequests: async (id: number, query: GitCommitQuery, signal?: AbortSignal) =>
    (await api.get<ApiPage<GitPullRequestItem>>(`/workspaces/${id}/git-activity/pull-requests`, { params: query, signal })).data,
  pullRequest: async (id: number, pullRequestId: number, signal?: AbortSignal) =>
    (await api.get<GitPullRequestDetails>(`/workspaces/${id}/git-activity/pull-requests/${pullRequestId}`, { signal })).data,
  commit: async (id: number, commitId: number, signal?: AbortSignal) =>
    (await api.get<GitCommitDetails>(`/workspaces/${id}/git-activity/commits/${commitId}`, { signal })).data,
  /** WS-GH-03: a synchronized commit (repository of the GitHub tab and SHA); 404 while it is not projected yet. */
  commitBySource: async (id: number, repositoryId: number | undefined, sha: string, signal?: AbortSignal) =>
    (await api.get<GitSourceCommitDetails>(`/workspaces/${id}/git-activity/commits/by-source`, {
      params: { repositoryId, sha }, signal,
    })).data,
};
