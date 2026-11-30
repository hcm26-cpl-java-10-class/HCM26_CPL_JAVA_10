package com.example.starter_project_2025.system.project.sprint_backlog;

import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.project.domain.Project;
import com.example.starter_project_2025.system.project.domain.ProjectStatus;
import com.example.starter_project_2025.system.project.milestone.domain.LatePolicyType;
import com.example.starter_project_2025.system.project.milestone.domain.Milestone;
import com.example.starter_project_2025.system.project.milestone.repository.MilestoneRepository;
import com.example.starter_project_2025.system.project.sprint.Sprint;
import com.example.starter_project_2025.system.project.sprint.SprintRepository;
import com.example.starter_project_2025.system.project.sprint.SprintStatus;
import com.example.starter_project_2025.system.project.sprint_backlog.audit.SprintBacklogAuditRepository;
import com.example.starter_project_2025.system.project.sprint.event.SprintOutboxRepository;
import com.example.starter_project_2025.system.project.task.Task;
import com.example.starter_project_2025.system.project.task.TaskRepository;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.rbac.permission.PermissionRepository;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * API acceptance tests of UFR-PRJ-003-02 (create / update / delete a Sprint
 * Backlog item, workflow, audit trail) and the sprint-scoped read endpoints.
 * <p>
 * Every test creates its own tenant / project / sprint / user, so the demo seed
 * data and the other tests never interfere.
 */
@SpringBootTest(properties = {
        "app.seed.board.enabled=false",
        "app.seed.team-allocation.enabled=false"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SprintBacklogApiIntegrationTest {

    static final String BACKLOG_ENDPOINT = "/api/sprint-backlogs";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired TransactionTemplate tx;
    @Autowired TenantRepository tenants;
    @Autowired UserRepository users;
    @Autowired RoleRepository roles;
    @Autowired PermissionRepository permissions;
    @Autowired com.example.starter_project_2025.system.project.ProjectRepository projects;
    @Autowired SprintRepository sprints;
    @Autowired SprintBacklogRepository backlogs;
    @Autowired SprintBacklogAuditRepository backlogAudits;
    @Autowired SprintOutboxRepository outbox;
    @Autowired MilestoneRepository milestones;
    @Autowired TaskRepository subtaskRepository;
    @Autowired UserDetailsService userDetails;
    @Autowired RefreshTokenService tokens;

    Long tenantId;
    Long projectId;
    Long sprintId;
    String token;

    @BeforeEach
    void fixture() {
        tx.executeWithoutResult(status -> {
            Tenant tenant = tenants.saveAndFlush(Tenant.builder()
                    .code("BKL-" + UUID.randomUUID())
                    .name("Backlog API test tenant")
                    .build());
            tenantId = tenant.getId();

            Role role = new Role();
            role.setName("BKL-" + UUID.randomUUID());
            role.setPermissions(new HashSet<>(permissions.findAll()));
            role = roles.saveAndFlush(role);

            User user = new User();
            user.setEmail(UUID.randomUUID() + "@backlog.test");
            user.setFirstName("Backlog");
            user.setLastName("Tester");
            user.setUserCode("U-" + UUID.randomUUID());
            user.setPasswordHash("unused-test-password");
            user.setTenant(tenant);
            user.setRoles(new HashSet<>(Set.of(role)));
            user = users.saveAndFlush(user);
            token = tokenFor(user);

            // The sprint demo seed owns project_id = 1; keep the fixture project
            // out of that range so the seeded demo sprint never interferes.
            projects.saveAndFlush(project("Seed offset project"));

            Project project = new Project();
            project.setTenantId(tenantId);
            project.setCode("PRJ-" + UUID.randomUUID());
            project.setName("Backlog project");
            project.setStatus(ProjectStatus.ACTIVE);
            projectId = projects.saveAndFlush(project).getId();

            Sprint sprint = Sprint.builder()
                    .projectId(projectId)
                    .name("Sprint " + UUID.randomUUID())
                    .sprintGoal("Backlog test sprint")
                    .startDate(LocalDateTime.now().plusDays(1))
                    .endDate(LocalDateTime.now().plusDays(8))
                    .status(SprintStatus.PLANNED)
                    .build();
            sprintId = sprints.saveAndFlush(sprint).getId();
        });
    }

    // ------------------------------------------------------------------
    // Create
    // ------------------------------------------------------------------

    @Test
    @DisplayName("POST /api/sprint-backlogs applies the defaults and derives the project from the sprint")
    void createAppliesDefaultsAndDerivesProjectFromSprint() throws Exception {
        String correlationId = "create-backlog-" + UUID.randomUUID();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("sprintId", sprintId);
        body.put("title", "  Build the login page  ");
        body.put("description", "  Form, validation and error states  ");

        String response = mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .header("X-Correlation-ID", correlationId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Build the login page"))
                .andExpect(jsonPath("$.description").value("Form, validation and error states"))
                .andExpect(jsonPath("$.status").value("TODO"))
                .andExpect(jsonPath("$.priority").value("MEDIUM"))
                .andExpect(jsonPath("$.workType").value("TASK"))
                .andExpect(jsonPath("$.projectId").value(projectId))
                .andExpect(jsonPath("$.sprintId").value(sprintId))
                .andExpect(jsonPath("$.version").value(0))
                .andReturn().getResponse().getContentAsString();

        JsonNode node = json.readTree(response);
        long itemId = node.get("id").asLong();
        assertThat(node.get("taskKey").asText()).matches("FA-\\d+");

        assertThat(backlogs.findById(itemId).orElseThrow().getTaskKey())
                .isEqualTo(node.get("taskKey").asText());

        assertThat(backlogAudits.findBySprintBacklogIdOrderByCreatedAtDesc(itemId))
                .anySatisfy(log -> {
                    assertThat(log.getAction()).isEqualTo("CREATE");
                    assertThat(log.getCorrelationId()).isEqualTo(correlationId);
                    assertThat(log.getBeforeState()).isNull();
                    assertThat(log.getAfterState()).contains("Build the login page");
                });

        assertThat(outbox.findAll())
                .filteredOn(event -> event.getAggregateId().equals(itemId))
                .anySatisfy(event -> {
                    assertThat(event.getAggregateType()).isEqualTo("SPRINT_BACKLOG");
                    assertThat(event.getEventType()).isEqualTo("SPRINT_BACKLOG_ITEM_CREATED");
                    assertThat(event.getCorrelationId()).isEqualTo(correlationId);
                });
    }

    @Test
    @DisplayName("A product backlog item can only be created in the TODO column")
    void createProductBacklogItemAcceptsOnlyTodo() throws Exception {
        Map<String, Object> invalid = new LinkedHashMap<>();
        invalid.put("projectId", projectId);
        invalid.put("title", "Product item that skips the sprint");
        invalid.put("status", "IN_PROGRESS");

        mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(invalid)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.status").exists());

        Map<String, Object> valid = new LinkedHashMap<>();
        valid.put("projectId", projectId);
        valid.put("title", "Product item waiting for a sprint");

        mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(valid)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sprintId").doesNotExist())
                .andExpect(jsonPath("$.status").value("TODO"));
    }

    @Test
    @DisplayName("POST validates the title, description, date pair and estimate")
    void createValidatesFields() throws Exception {
        assertFieldError("a".repeat(201), null, null, null, null, "title");
        assertFieldError("Valid title", "a".repeat(1001), null, null, null, "description");
        assertFieldError("Valid title", null, "2026-12-01T09:00:00", null, null, "endDate");
        assertFieldError("Valid title", null, null, "2026-12-01T09:00:00", null, "startDate");
        assertFieldError("Valid title", null, "2026-12-10T09:00:00", "2026-12-01T09:00:00", null, "endDate");
        assertFieldError("Valid title", null, null, null, -0.5, "estimatedHours");
    }

    @Test
    @DisplayName("POST rejects an unknown sprint id with a field error")
    void createRejectsUnknownSprint() throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("sprintId", 999_999_999L);
        body.put("title", "Item of a missing sprint");

        mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.sprintId[0]", containsString("không tồn tại")));
    }

    @Test
    @DisplayName("A missing milestone answers 404, an active milestone can be linked")
    void createLinksActiveMilestoneAndRejectsMissingOne() throws Exception {
        Map<String, Object> missing = new LinkedHashMap<>();
        missing.put("sprintId", sprintId);
        missing.put("title", "Item with a stale milestone");
        missing.put("milestoneId", UUID.randomUUID().toString());

        mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(missing)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message", containsString("Milestone")));

        UUID milestoneId = createMilestone("Backlog milestone");

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("sprintId", sprintId);
        body.put("title", "Item linked to a milestone");
        body.put("milestoneId", milestoneId.toString());

        mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.milestoneId").value(milestoneId.toString()))
                .andExpect(jsonPath("$.milestoneName").value("Backlog milestone"));
    }

    // ------------------------------------------------------------------
    // Update
    // ------------------------------------------------------------------

    @Test
    @DisplayName("The status workflow only allows adjacent moves of the four columns")
    void updateEnforcesAdjacentStatusWorkflow() throws Exception {
        long itemId = createBacklogItem(Map.of("sprintId", sprintId, "title", "Workflow item"));

        update(itemId, Map.of("status", "DONE"), 422)
                .andExpect(jsonPath("$.errors.status[0]", containsString("Cannot transition")));

        update(itemId, Map.of("status", "IN_PROGRESS"), 200);
        update(itemId, Map.of("status", "REVIEW"), 200);
        update(itemId, Map.of("status", "TODO"), 422);
        update(itemId, Map.of("status", "DONE"), 200);
        update(itemId, Map.of("status", "REVIEW"), 200);

        assertThat(backlogs.findById(itemId).orElseThrow().getStatus())
                .isEqualTo(SprintBacklogStatus.REVIEW);
    }

    @Test
    @DisplayName("The description limit is only enforced when the description changes")
    void updateValidatesDescriptionOnlyWhenChanged() throws Exception {
        long itemId = createBacklogItemDirectly(sprintId, "Long description item", SprintBacklogStatus.TODO);
        tx.executeWithoutResult(status ->
                backlogs.findById(itemId).orElseThrow().setDescription("a".repeat(1000)));

        mvc.perform(put(BACKLOG_ENDPOINT + "/" + itemId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Renamed item\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Renamed item"))
                .andExpect(jsonPath("$.description", org.hamcrest.Matchers.hasLength(1000)));

        update(itemId, Map.of("description", "b".repeat(1001)), 422)
                .andExpect(jsonPath("$.errors.description").exists());

        update(itemId, Map.of("description", "b".repeat(1000)), 200);
    }

    @Test
    @DisplayName("clearAssignee / clearMilestone explicitly remove the existing values")
    void updateClearsAssigneeAndMilestoneExplicitly() throws Exception {
        UUID milestoneId = createMilestone("Milestone to clear");

        long itemId = createBacklogItem(Map.of(
                "sprintId", sprintId,
                "title", "Item with milestone and assignee",
                "milestoneId", milestoneId.toString()));

        tx.executeWithoutResult(status ->
                backlogs.findById(itemId).orElseThrow().setAssigneeProjectMemberId(4242L));

        update(itemId, Map.of("clearAssignee", true, "clearMilestone", true), 200);

        SprintBacklog saved = backlogs.findById(itemId).orElseThrow();
        assertThat(saved.getAssigneeProjectMemberId()).isNull();
        assertThat(saved.getMilestone()).isNull();
    }

    @Test
    @DisplayName("Moving a product backlog item into a sprint resets it to TODO")
    void updateMovesProductBacklogItemIntoPlannedSprintAsTodo() throws Exception {
        long itemId = createBacklogItemDirectly(null, "Product backlog item", SprintBacklogStatus.TODO);

        update(itemId, Map.of("sprintId", sprintId), 200)
                .andExpect(jsonPath("$.sprintId").value(sprintId))
                .andExpect(jsonPath("$.status").value("TODO"));

        long another = createBacklogItemDirectly(null, "Another product item", SprintBacklogStatus.TODO);

        update(another, Map.of("sprintId", sprintId, "status", "IN_PROGRESS"), 422)
                .andExpect(jsonPath("$.errors.status[0]", containsString("TODO")));
    }

    // ------------------------------------------------------------------
    // Delete
    // ------------------------------------------------------------------

    @Test
    @DisplayName("DELETE is rejected while the item has subtask history")
    void deleteRejectsItemWithSubtaskHistory() throws Exception {
        long itemId = createBacklogItemDirectly(sprintId, "Item with subtask", SprintBacklogStatus.TODO);

        Task subtask = tx.execute(status -> subtaskRepository.saveAndFlush(Task.builder()
                .projectId(UUID.randomUUID())
                .backlogItem(backlogs.findById(itemId).orElseThrow())
                .title("Subtask of the backlog item")
                .createdBy(1L)
                .updatedBy(1L)
                .build()));

        mvc.perform(delete(BACKLOG_ENDPOINT + "/" + itemId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.subtasks").exists());

        tx.executeWithoutResult(status -> subtaskRepository.delete(subtask));

        mvc.perform(delete(BACKLOG_ENDPOINT + "/" + itemId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());

        assertThat(backlogs.findById(itemId)).isEmpty();
    }

    // ------------------------------------------------------------------
    // Reads and permissions
    // ------------------------------------------------------------------

    @Test
    @DisplayName("Items are listed by sprint and resolved by Task ID")
    void listsBySprintAndFindsByTaskKey() throws Exception {
        JsonNode first = createBacklogItemResponse(Map.of("sprintId", sprintId, "title", "First listed item"));
        JsonNode second = createBacklogItemResponse(Map.of("sprintId", sprintId, "title", "Second listed item"));

        mvc.perform(get(BACKLOG_ENDPOINT + "/by-sprint/" + sprintId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].id").value(first.get("id").asInt()))
                .andExpect(jsonPath("$[1].id").value(second.get("id").asInt()));

        String key = first.get("taskKey").asText();
        mvc.perform(get(BACKLOG_ENDPOINT + "/by-key/" + key.toLowerCase(Locale.ROOT))
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(first.get("id").asInt()));

        mvc.perform(get(BACKLOG_ENDPOINT + "/by-key/FA-999999999")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Sprint Backlog endpoints require a session and the SPRINT_BACKLOG_* permissions")
    void backlogEndpointsRequireSessionAndPermissions() throws Exception {
        mvc.perform(post(BACKLOG_ENDPOINT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("projectId", projectId, "title", "No session"))))
                .andExpect(status().isUnauthorized());

        String noPermissionToken = tokenWithPermissions();

        mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + noPermissionToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("projectId", projectId, "title", "No permission"))))
                .andExpect(status().isForbidden());

        mvc.perform(get(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + noPermissionToken))
                .andExpect(status().isForbidden());
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private String tokenFor(User user) {
        var principal = userDetails.loadUserByUsername(user.getEmail());
        return tokens.generateAccessToken(new UsernamePasswordAuthenticationToken(
                principal, null, principal.getAuthorities()));
    }

    private Project project(String name) {
        Project project = new Project();
        project.setTenantId(tenantId);
        project.setCode("PRJ-" + UUID.randomUUID());
        project.setName(name);
        project.setStatus(ProjectStatus.ACTIVE);
        return project;
    }

    private String tokenWithPermissions(String... permissionNames) {
        AtomicReference<String> result = new AtomicReference<>();
        tx.executeWithoutResult(status -> {
            Role role = new Role();
            role.setName("LIMITED-" + UUID.randomUUID());
            role.setPermissions(new HashSet<>(Arrays.stream(permissionNames)
                    .map(name -> permissions.findByName(name).orElseThrow())
                    .toList()));
            role = roles.saveAndFlush(role);

            User user = new User();
            user.setEmail(UUID.randomUUID() + "@backlog-limited.test");
            user.setFirstName("Limited");
            user.setLastName("Tester");
            user.setUserCode("U-" + UUID.randomUUID());
            user.setPasswordHash("unused-test-password");
            user.setTenant(tenants.findById(tenantId).orElseThrow());
            user.setRoles(new HashSet<>(Set.of(role)));
            result.set(tokenFor(users.saveAndFlush(user)));
        });
        return result.get();
    }

    private UUID createMilestone(String title) {
        return tx.execute(status -> milestones.saveAndFlush(Milestone.create(
                tenantId,
                projectId,
                null,
                title,
                null,
                Instant.now().plus(Duration.ofDays(7)),
                true,
                null,
                null,
                LatePolicyType.NO_LATE,
                null,
                null,
                UUID.randomUUID(),
                Instant.now()
        )).getId());
    }

    private JsonNode createBacklogItemResponse(Map<String, Object> body) throws Exception {
        String response = mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(response);
    }

    private long createBacklogItem(Map<String, Object> body) throws Exception {
        return createBacklogItemResponse(body).get("id").asLong();
    }

    private Long createBacklogItemDirectly(Long targetSprintId, String title, SprintBacklogStatus status) {
        return tx.execute(session -> {
            SprintBacklog item = new SprintBacklog();
            if (targetSprintId != null) {
                item.setSprint(sprints.findById(targetSprintId).orElseThrow());
            }
            item.setProjectId(projectId);
            item.setTitle(title);
            item.setStatus(status);
            item.setPriority(SprintBacklogPriority.MEDIUM);
            item.setWorkType(SprintBacklogWorkType.TASK);
            return backlogs.saveAndFlush(item).getId();
        });
    }

    private org.springframework.test.web.servlet.ResultActions update(long itemId,
                                                                      Map<String, Object> body,
                                                                      int expectedStatus) throws Exception {
        return mvc.perform(put(BACKLOG_ENDPOINT + "/" + itemId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().is(expectedStatus));
    }

    private void assertFieldError(String title,
                                  String description,
                                  String startDate,
                                  String endDate,
                                  Double estimatedHours,
                                  String field) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("sprintId", sprintId);
        body.put("title", title);
        if (description != null) body.put("description", description);
        if (startDate != null) body.put("startDate", startDate);
        if (endDate != null) body.put("endDate", endDate);
        if (estimatedHours != null) body.put("estimatedHours", estimatedHours);

        mvc.perform(post(BACKLOG_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors." + field).exists());
    }
}
