package com.example.starter_project_2025.system.git_integration.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

import java.util.Map;

/** Business error of the Git Integration module, rendered with a stable {@code code} for the frontend. */
@Getter
public class GitIntegrationException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    /** GIT_RATE_LIMITED: seconds until GitHub accepts requests again. */
    private final Long retryAfterSeconds;
    /** GIT_INSTALLATION_NOT_ACTIVE: the installation's current status. */
    private final String installationStatus;
    /** GI-04: context for the frontend, e.g. the repository already linked or the master project. */
    private final Map<String, Object> details;

    public GitIntegrationException(HttpStatus status, String code, String message) {
        this(status, code, message, null, null, null);
    }

    private GitIntegrationException(HttpStatus status, String code, String message,
                                    Long retryAfterSeconds, String installationStatus) {
        this(status, code, message, retryAfterSeconds, installationStatus, null);
    }

    private GitIntegrationException(HttpStatus status, String code, String message,
                                    Long retryAfterSeconds, String installationStatus, Map<String, Object> details) {
        super(message);
        this.status = status;
        this.code = code;
        this.retryAfterSeconds = retryAfterSeconds;
        this.installationStatus = installationStatus;
        this.details = details;
    }

    private static GitIntegrationException withDetails(HttpStatus status, String code, String message,
                                                       Map<String, Object> details) {
        return new GitIntegrationException(status, code, message, null, null, details);
    }

    // ---- GI-04: link a repository to a master project -------------------------------------------

    public static GitIntegrationException webhookEventNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_WEBHOOK_EVENT_NOT_FOUND",
                "Webhook event not found");
    }

    public static GitIntegrationException webhookEventNotReplayable() {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_WEBHOOK_EVENT_NOT_REPLAYABLE",
                "Only FAILED events, or IGNORED push / pull request / review events, can be replayed");
    }

    public static GitIntegrationException webhookPayloadPurged() {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_WEBHOOK_PAYLOAD_PURGED",
                "The event payload was deleted after its retention period, so it cannot be replayed");
    }

    // ---- GI-07: disconnect GitHub -------------------------------------------------------------------

    public static GitIntegrationException disconnectConfirmationMismatch() {
        return new GitIntegrationException(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_DISCONNECT_CONFIRMATION_MISMATCH",
                "The account or organization name you entered does not match");
    }

    // ---- SY-06: synchronization history ------------------------------------------------------------

    public static GitIntegrationException syncHistoryNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_SYNC_HISTORY_NOT_FOUND",
                "This synchronization was not found in the project");
    }

    public static GitIntegrationException repositoryNotReceiving() {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_REPOSITORY_NOT_RECEIVING",
                "The repository was unlinked or disconnected, so the event will not be processed");
    }

    public static GitIntegrationException pullRequestNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_PULL_REQUEST_NOT_FOUND",
                "Pull request not found");
    }

    public static GitIntegrationException backlogItemNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_BACKLOG_ITEM_NOT_FOUND",
                "Task not found");
    }

    // ---- GI-06: connect GitHub account & map to project member ----------------------------------------

    /** AC06: neither a member of the master project nor of one of its modules. */
    public static GitIntegrationException notProjectMember() {
        return new GitIntegrationException(HttpStatus.FORBIDDEN, "GIT_NOT_PROJECT_MEMBER",
                "You are not a member of this project or one of its modules, so you cannot connect GitHub");
    }

    /** AC04: the GitHub account is already linked to another internal account. */
    public static GitIntegrationException identityLinkedElsewhere() {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_IDENTITY_LINKED_ELSEWHERE",
                "This GitHub account is already linked to another account in the system");
    }

    /** The user already proved another GitHub account. */
    public static GitIntegrationException identityMismatch(String linkedLogin) {
        return withDetails(HttpStatus.CONFLICT, "GIT_IDENTITY_MISMATCH",
                "Your account is already linked to another GitHub account",
                linkedLogin == null ? null : Map.of("login", linkedLogin));
    }

    /** AC05: the GitHub account is mapped to another member of the master project. */
    public static GitIntegrationException accountMappedToOtherMember() {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_ACCOUNT_MAPPED_TO_OTHER_MEMBER",
                "This GitHub account is already mapped to another member of the project");
    }

    public static GitIntegrationException accountMappingNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_ACCOUNT_MAPPING_NOT_FOUND",
                "This member has no GitHub account mapped in this project");
    }

    public static GitIntegrationException contributorNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_CONTRIBUTOR_NOT_FOUND",
                "Contributor not found");
    }

    /** BR4: a GitHub account is mapped only by its owner through Connect. */
    public static GitIntegrationException contributorHasGitHubId() {
        return new GitIntegrationException(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_CONTRIBUTOR_HAS_GITHUB_ID",
                "This contributor has a GitHub account: its owner must connect GitHub themselves");
    }

    public static GitIntegrationException assigneeNotMember() {
        return new GitIntegrationException(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_ASSIGNEE_NOT_MEMBER",
                "The assignee is not a member of this project or one of its modules");
    }

    // ---- TM-03: manual task links ------------------------------------------------------------------

    public static GitIntegrationException taskLinkNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_TASK_LINK_NOT_FOUND",
                "Task link not found");
    }

    public static GitIntegrationException taskOutsideProject() {
        return new GitIntegrationException(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_TASK_OUTSIDE_PROJECT",
                "The task does not belong to the repository's master project or its modules");
    }

    public static GitIntegrationException taskInactive() {
        return new GitIntegrationException(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_TASK_INACTIVE",
                "The task was deleted and cannot be linked");
    }

    public static GitIntegrationException taskLinkTypeNotSupported() {
        return new GitIntegrationException(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_TASK_LINK_TYPE_NOT_SUPPORTED",
                "Only pull requests can be linked manually");
    }

    public static GitIntegrationException projectNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_PROJECT_NOT_FOUND",
                "Project not found");
    }

    /** AC05: modules share the master project's repository. */
    public static GitIntegrationException projectNotMaster(Object masterProject) {
        return withDetails(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_PROJECT_NOT_MASTER",
                "Modules share the master project's repository. Link the repository on the master project",
                Map.of("masterProject", masterProject));
    }

    public static GitIntegrationException projectNotLinkable(String projectStatus) {
        return withDetails(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_PROJECT_NOT_LINKABLE",
                "The project has ended or is inactive, so a repository cannot be linked",
                Map.of("projectStatus", projectStatus));
    }

    /** AC02: the master project already has an ACTIVE repository. */
    public static GitIntegrationException projectAlreadyLinked(Object repository) {
        return withDetails(HttpStatus.CONFLICT, "GIT_PROJECT_ALREADY_LINKED",
                "The project already has a linked repository",
                Map.of("repository", repository));
    }

    /** AC03: the repository is ACTIVE in another master project. */
    public static GitIntegrationException repositoryInUse(Object linkedProject) {
        return withDetails(HttpStatus.CONFLICT, "GIT_REPOSITORY_IN_USE",
                "The repository is already used by another project",
                linkedProject == null ? null : Map.of("linkedProject", linkedProject));
    }

    /** AC04: the GitHub App cannot access the repository (any more). */
    public static GitIntegrationException repositoryNotAccessible() {
        return new GitIntegrationException(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_REPOSITORY_NOT_ACCESSIBLE",
                "The GitHub App cannot access this repository");
    }

    /** GI-05: this repository is the project's repository but DISCONNECTED / ERROR: sync it again or unlink it. */
    public static GitIntegrationException repositoryNeedsAttention(Object repository) {
        return withDetails(HttpStatus.CONFLICT, "GIT_REPOSITORY_NEEDS_ATTENTION",
                "This repository is linked but disconnected or failing. Sync it again or unlink it",
                Map.of("repository", repository));
    }

    /** GI-05: the project's repository changed since the page was loaded (unlink of another connection). */
    public static GitIntegrationException repositoryChanged() {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_REPOSITORY_CHANGED",
                "The project's repository just changed. Reload and check again");
    }

    /** GI-05: "Sync again" is limited to one GitHub check per connection every few seconds. */
    public static GitIntegrationException recheckTooSoon() {
        return new GitIntegrationException(HttpStatus.TOO_MANY_REQUESTS, "GIT_RECHECK_TOO_SOON",
                "A check just finished. Try again in a few seconds");
    }

    public static GitIntegrationException repositoryArchived() {
        return new GitIntegrationException(HttpStatus.UNPROCESSABLE_ENTITY, "GIT_REPOSITORY_ARCHIVED",
                "The repository is archived or disabled on GitHub, so it cannot be linked");
    }

    /** WS-GH-02: {@code range} (or the since/until of a custom range) of the insights is not valid. */
    public static GitIntegrationException insightsRangeInvalid() {
        return new GitIntegrationException(HttpStatus.BAD_REQUEST, "GIT_INSIGHTS_RANGE_INVALID",
                "Invalid period (supported: 7d, 30d, 90d, 6m, 1y, all; custom needs since ≤ until ≤ today)");
    }

    public static GitIntegrationException repositoryNotLinked() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_REPOSITORY_NOT_LINKED",
                "The project has no linked repository");
    }

    public static GitIntegrationException installationNotFound() {
        return new GitIntegrationException(HttpStatus.NOT_FOUND, "GIT_INSTALLATION_NOT_FOUND",
                "GitHub connection not found");
    }

    public static GitIntegrationException installationNotActive(String installationStatus) {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_INSTALLATION_NOT_ACTIVE",
                "The GitHub connection is not active", null, installationStatus);
    }

    /** GI-02: GitHub refused the installation (token 401/404); "Check again" or reconnect. */
    public static GitIntegrationException installationError() {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_INSTALLATION_ERROR",
                "GitHub refused the connection. Check the GitHub connection", null, "ERROR");
    }

    /** GI-02: an installation in the given status, as the error a user request gets. */
    public static GitIntegrationException installationBroken(String installationStatus) {
        return "ERROR".equals(installationStatus) ? installationError() : installationNotActive(installationStatus);
    }

    public static GitIntegrationException rateLimited(Long retryAfterSeconds) {
        return new GitIntegrationException(HttpStatus.TOO_MANY_REQUESTS, "GIT_RATE_LIMITED",
                "GitHub is rate limiting requests. Try again later", retryAfterSeconds, null);
    }

    public static GitIntegrationException disabled() {
        return new GitIntegrationException(HttpStatus.SERVICE_UNAVAILABLE, "GIT_INTEGRATION_DISABLED",
                "GitHub integration is not enabled on this system");
    }

    public static GitIntegrationException stateInvalid() {
        return new GitIntegrationException(HttpStatus.BAD_REQUEST, "GIT_STATE_INVALID",
                "The GitHub connection session is invalid or has expired. Try connecting again");
    }

    public static GitIntegrationException denied() {
        return new GitIntegrationException(HttpStatus.BAD_REQUEST, "GIT_AUTHORIZATION_DENIED",
                "The GitHub connection failed because access was denied");
    }

    public static GitIntegrationException callbackInvalid() {
        return new GitIntegrationException(HttpStatus.BAD_REQUEST, "GIT_CALLBACK_INVALID",
                "GitHub returned invalid data. Try connecting again");
    }

    public static GitIntegrationException installationNotOwned() {
        return new GitIntegrationException(HttpStatus.FORBIDDEN, "GIT_INSTALLATION_NOT_OWNED",
                "The GitHub installation does not belong to the authenticated account");
    }

    public static GitIntegrationException linkedElsewhere() {
        return new GitIntegrationException(HttpStatus.CONFLICT, "GIT_INSTALLATION_LINKED_ELSEWHERE",
                "This GitHub installation is already connected by another organization in the system");
    }

    public static GitIntegrationException providerUnavailable() {
        return new GitIntegrationException(HttpStatus.BAD_GATEWAY, "GIT_PROVIDER_UNAVAILABLE",
                "GitHub could not be reached. Try again later");
    }
}
