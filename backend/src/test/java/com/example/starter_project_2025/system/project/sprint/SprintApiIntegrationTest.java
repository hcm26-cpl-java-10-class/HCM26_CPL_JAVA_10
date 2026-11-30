package com.example.starter_project_2025.system.project.sprint;

import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.project.domain.Project;
import com.example.starter_project_2025.system.project.domain.ProjectStatus;
import com.example.starter_project_2025.system.project.sprint.audit.SprintAuditRepository;
import com.example.starter_project_2025.system.project.sprint.event.SprintOutboxRepository;
import com.example.starter_project_2025.system.project.sprint_backlog.SprintBacklog;
import com.example.starter_project_2025.system.project.sprint_backlog.SprintBacklogPriority;
import com.example.starter_project_2025.system.project.sprint_backlog.SprintBacklogRepository;
import com.example.starter_project_2025.system.project.sprint_backlog.SprintBacklogStatus;
import com.example.starter_project_2025.system.project.sprint_backlog.SprintBacklogWorkType;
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

import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * API acceptance tests of UFR-PRJ-003-01 (create / update / delete a Sprint,
 * audit trail, outbox event) and UFR-PRJ-003-03 (sprint planning board).
 * <p>
 * Every test creates its own tenant / project / user so that the demo seed data
 * and the other tests never interfere.
 */
@SpringBootTest(properties = {
        "app.seed.board.enabled=false",
        "app.seed.team-allocation.enabled=false"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SprintApiIntegrationTest {

    static final String SPRINT_ENDPOINT = "/api/sprints";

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
    @Autowired SprintAuditRepository sprintAudits;
    @Autowired SprintOutboxRepository outbox;
    @Autowired UserDetailsService userDetails;
    @Autowired RefreshTokenService tokens;

    Long tenantId;
    Long projectId;
    Long otherProjectId;
    String token;

    @BeforeEach
    void fixture() {
        tx.executeWithoutResult(status -> {
            Tenant tenant = tenants.saveAndFlush(Tenant.builder()
                    .code("SPR-" + UUID.randomUUID())
                    .name("Sprint API test tenant")
                    .build());
            tenantId = tenant.getId();

            Role role = new Role();
            role.setName("SPR-" + UUID.randomUUID());
            role.setPermissions(new HashSet<>(permissions.findAll()));
            role = roles.saveAndFlush(role);

            User user = new User();
            user.setEmail(UUID.randomUUID() + "@sprint.test");
            user.setFirstName("Sprint");
            user.setLastName("Tester");
            user.setUserCode("U-" + UUID.randomUUID());
            user.setPasswordHash("unused-test-password");
            user.setTenant(tenant);
            user.setRoles(new HashSet<>(Set.of(role)));
            user = users.saveAndFlush(user);
            token = tokenFor(user);

            // The sprint demo seed owns project_id = 1; keep the fixture projects
            // out of that range so the seeded ACTIVE sprint never interferes.
            projects.saveAndFlush(project("Seed offset project"));
            projectId = projects.saveAndFlush(project("Sprint project")).getId();
            otherProjectId = projects.saveAndFlush(project("Other sprint project")).getId();
        });
    }

    // ------------------------------------------------------------------
    // UFR-PRJ-003-01 - create
    // ------------------------------------------------------------------

    @Test
    @DisplayName("POST /api/sprints trims the input, forces PLANNED and writes audit + outbox")
    void createNormalizesInputAndForcesPlannedStatus() throws Exception {
        String correlationId = "create-sprint-" + UUID.randomUUID();

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", "  Sprint Alpha  ");
        body.put("sprintGoal", "  Deliver the alpha release  ");
        body.put("startDate", "2026-12-01T09:00:00");
        body.put("endDate", "2026-12-10T17:00:00");
        body.put("status", "ACTIVE");
        body.put("isActive", true);
        body.put("projectId", projectId);

        String response = mvc.perform(post(SPRINT_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .header("X-Correlation-ID", correlationId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Sprint Alpha"))
                .andExpect(jsonPath("$.sprintGoal").value("Deliver the alpha release"))
                .andExpect(jsonPath("$.status").value("PLANNED"))
                .andExpect(jsonPath("$.version").value(0))
                .andExpect(jsonPath("$.projectId").value(projectId))
                .andReturn().getResponse().getContentAsString();

        long sprintId = json.readTree(response).get("id").asLong();

        assertThat(sprints.findById(sprintId).orElseThrow().getStatus()).isEqualTo(SprintStatus.PLANNED);
        assertThat(sprints.findById(sprintId).orElseThrow().getProjectId()).isEqualTo(projectId);

        assertThat(sprintAudits.findBySprintIdOrderByCreatedAtDesc(sprintId))
                .anySatisfy(log -> {
                    assertThat(log.getAction()).isEqualTo("CREATE");
                    assertThat(log.getCorrelationId()).isEqualTo(correlationId);
                    assertThat(log.getBeforeState()).isNull();
                    assertThat(log.getAfterState()).contains("Sprint Alpha");
                });

        assertThat(outbox.findAll())
                .filteredOn(event -> event.getAggregateId().equals(sprintId))
                .anySatisfy(event -> {
                    assertThat(event.getAggregateType()).isEqualTo("SPRINT");
                    assertThat(event.getEventType()).isEqualTo("SPRINT_CREATED");
                    assertThat(event.getCorrelationId()).isEqualTo(correlationId);
                });
    }

    @Test
    @DisplayName("POST /api/sprints answers 422 with field errors for an invalid payload")
    void createRejectsInvalidPayloadWithFieldErrors() throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", "   ");
        body.put("sprintGoal", "");
        body.put("startDate", "2026-12-10T09:00:00");
        body.put("endDate", "2026-12-01T09:00:00");
        body.put("projectId", projectId);

        mvc.perform(post(SPRINT_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.name").exists())
                .andExpect(jsonPath("$.errors.sprintGoal").exists())
                .andExpect(jsonPath("$.errors.endDate").exists());
    }

    @Test
    @DisplayName("Sprint names are unique per project, two projects may reuse the same name")
    void createRejectsDuplicateNameInsideTheSameProjectOnly() throws Exception {
        createSprint("Sprint Unique " + UUID.randomUUID(), projectId, 200);

        String duplicated = "Sprint Dup " + UUID.randomUUID();
        createSprint(duplicated, projectId, 200);
        createSprint(duplicated, projectId, 409);

        createSprint(duplicated, otherProjectId, 200);
    }

    // ------------------------------------------------------------------
    // UFR-PRJ-003-01 - lifecycle
    // ------------------------------------------------------------------

    @Test
    @DisplayName("A sprint can only start when it holds at least one backlog item")
    void startRequiresAtLeastOneBacklogItem() throws Exception {
        long sprintId = createSprint("Sprint Start " + UUID.randomUUID(), projectId, 200);

        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"ACTIVE\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.status[0]", containsString("Sprint Backlog")));

        addBacklogItem(sprintId, "First item", SprintBacklogStatus.TODO);

        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"ACTIVE\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    @DisplayName("Only one sprint of a project may be ACTIVE at a time")
    void startRejectsSecondActiveSprint() throws Exception {
        long first = createSprint("Sprint Active 1 " + UUID.randomUUID(), projectId, 200);
        addBacklogItem(first, "Item of first sprint", SprintBacklogStatus.TODO);
        updateStatus(first, "ACTIVE", 200);

        long second = createSprint("Sprint Active 2 " + UUID.randomUUID(), projectId, 200);
        addBacklogItem(second, "Item of second sprint", SprintBacklogStatus.TODO);

        mvc.perform(put(SPRINT_ENDPOINT + "/" + second)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"ACTIVE\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.status[0]", containsString("Active")));
    }

    @Test
    @DisplayName("Invalid lifecycle transitions are rejected, closed sprints stay closed")
    void rejectsInvalidStatusTransitions() throws Exception {
        long sprintId = createSprint("Sprint Lifecycle " + UUID.randomUUID(), projectId, 200);

        updateStatus(sprintId, "COMPLETED", 422);

        updateStatus(sprintId, "CANCELLED", 200);
        updateStatus(sprintId, "ACTIVE", 422);
        updateStatus(sprintId, "COMPLETED", 422);
    }

    @Test
    @DisplayName("A sprint can only be COMPLETED when every backlog item is DONE")
    void completeRequiresEveryBacklogItemDone() throws Exception {
        long sprintId = createSprint("Sprint Complete " + UUID.randomUUID(), projectId, 200);
        long itemId = addBacklogItem(sprintId, "Unfinished work item", SprintBacklogStatus.TODO);
        updateStatus(sprintId, "ACTIVE", 200);

        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"COMPLETED\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.status[0]", containsString("Backlog item")))
                .andExpect(jsonPath("$.errors.status[0]", containsString("Unfinished work item")));

        tx.executeWithoutResult(status ->
                backlogs.findById(itemId).orElseThrow().setStatus(SprintBacklogStatus.DONE));

        updateStatus(sprintId, "COMPLETED", 200);
    }

    // ------------------------------------------------------------------
    // UFR-PRJ-003-03 - sprint planning board
    // ------------------------------------------------------------------

    @Test
    @DisplayName("The planning board moves items into the sprint and back to the product backlog")
    void planningBoardMovesItemsBetweenSprintAndProductBacklog() throws Exception {
        long sprintId = createSprint("Sprint Board " + UUID.randomUUID(), projectId, 200);
        long sprintItemId = addBacklogItem(sprintId, "Planned item", SprintBacklogStatus.TODO);
        long productItemId = addProductBacklogItem("Product item");

        mvc.perform(get(SPRINT_ENDPOINT + "/" + sprintId + "/backlog-items")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canPlan").value(true))
                .andExpect(jsonPath("$.sprintItems[0].id").value((int) sprintItemId))
                .andExpect(jsonPath("$.sprintItems[0].sprintOrder").value(1))
                .andExpect(jsonPath("$.productBacklogItems[*].id", hasItem((int) productItemId)));

        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId + "/backlog-items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("taskIds", List.of(productItemId, sprintItemId)))))
                .andExpect(status().isOk())
                // The board renders the sprint items ordered by id; the submitted
                // list only decides which items belong to the sprint scope.
                .andExpect(jsonPath("$.sprintItems[*].id", hasItem((int) sprintItemId)))
                .andExpect(jsonPath("$.sprintItems[*].id", hasItem((int) productItemId)))
                .andExpect(jsonPath("$.sprintItems[0].sprintOrder").value(1))
                .andExpect(jsonPath("$.sprintItems[1].sprintOrder").value(2));

        assertThat(backlogs.findById(productItemId).orElseThrow().getSprint().getId()).isEqualTo(sprintId);

        // Removing an item from the submitted scope returns it to the product backlog.
        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId + "/backlog-items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("taskIds", List.of(sprintItemId)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.productBacklogItems[*].id", hasItem((int) productItemId)));

        assertThat(backlogs.findById(productItemId).orElseThrow().getSprint()).isNull();
    }

    @Test
    @DisplayName("The planning board rejects duplicated or unknown backlog item ids")
    void planningBoardRejectsDuplicatedAndUnknownIds() throws Exception {
        long sprintId = createSprint("Sprint Board Errors " + UUID.randomUUID(), projectId, 200);
        long itemId = addBacklogItem(sprintId, "Board item", SprintBacklogStatus.TODO);

        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId + "/backlog-items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("taskIds", List.of(itemId, itemId)))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.taskIds[0]", containsString("trùng")));

        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId + "/backlog-items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(Map.of("taskIds", List.of(999_999_999L)))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.taskIds[0]", containsString("không tồn tại")));
    }

    @Test
    @DisplayName("A cancelled sprint keeps its scope locked")
    void planningBoardLocksScopeForCancelledSprint() throws Exception {
        long sprintId = createSprint("Sprint Cancelled " + UUID.randomUUID(), projectId, 200);
        updateStatus(sprintId, "CANCELLED", 200);

        mvc.perform(get(SPRINT_ENDPOINT + "/" + sprintId + "/backlog-items")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.canPlan").value(false))
                .andExpect(jsonPath("$.statusMessage").exists());

        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId + "/backlog-items")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"taskIds\":[]}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors.status[0]", containsString("hủy")));
    }

    // ------------------------------------------------------------------
    // Delete / audit / permissions
    // ------------------------------------------------------------------

    @Test
    @DisplayName("DELETE writes a DELETE audit entry and an unknown sprint answers 404")
    void deleteSprintWritesAuditAndUnknownSprintIsNotFound() throws Exception {
        long sprintId = createSprint("Sprint Delete " + UUID.randomUUID(), projectId, 200);

        mvc.perform(delete(SPRINT_ENDPOINT + "/" + sprintId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());

        assertThat(sprints.findById(sprintId)).isEmpty();
        assertThat(sprintAudits.findBySprintIdOrderByCreatedAtDesc(sprintId))
                .anySatisfy(log -> {
                    assertThat(log.getAction()).isEqualTo("DELETE");
                    assertThat(log.getBeforeState()).contains("Sprint Delete");
                    assertThat(log.getAfterState()).isNull();
                });

        mvc.perform(get(SPRINT_ENDPOINT + "/" + sprintId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Sprint endpoints require a session and the SPRINT_* permissions")
    void sprintEndpointsRequireSessionAndPermissions() throws Exception {
        mvc.perform(post(SPRINT_ENDPOINT)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validSprintBody("No session", projectId)))
                .andExpect(status().isUnauthorized());

        String readOnlyToken = tokenWithPermissions("SPRINT_READ");

        mvc.perform(post(SPRINT_ENDPOINT)
                        .header("Authorization", "Bearer " + readOnlyToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validSprintBody("Read only", projectId)))
                .andExpect(status().isForbidden());

        mvc.perform(get(SPRINT_ENDPOINT)
                        .header("Authorization", "Bearer " + readOnlyToken))
                .andExpect(status().isOk());
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private Project project(String name) {
        Project project = new Project();
        project.setTenantId(tenantId);
        project.setCode("PRJ-" + UUID.randomUUID());
        project.setName(name);
        project.setStatus(ProjectStatus.ACTIVE);
        return project;
    }

    private String tokenFor(User user) {
        var principal = userDetails.loadUserByUsername(user.getEmail());
        return tokens.generateAccessToken(new UsernamePasswordAuthenticationToken(
                principal, null, principal.getAuthorities()));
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
            user.setEmail(UUID.randomUUID() + "@sprint-limited.test");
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

    private String validSprintBody(String name, Long targetProjectId) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", name + " " + UUID.randomUUID());
        body.put("sprintGoal", "Goal of " + name);
        body.put("startDate", "2026-12-01T09:00:00");
        body.put("endDate", "2026-12-10T17:00:00");
        body.put("projectId", targetProjectId);
        return json.writeValueAsString(body);
    }

    private long createSprint(String name, Long targetProjectId, int expectedStatus) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("name", name);
        body.put("sprintGoal", "Goal of " + name);
        body.put("startDate", "2026-12-01T09:00:00");
        body.put("endDate", "2026-12-10T17:00:00");
        body.put("projectId", targetProjectId);

        String response = mvc.perform(post(SPRINT_ENDPOINT)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)))
                .andExpect(status().is(expectedStatus))
                .andReturn().getResponse().getContentAsString();

        JsonNode node = json.readTree(response);
        return node.has("id") ? node.get("id").asLong() : -1L;
    }

    private void updateStatus(long sprintId, String status, int expectedStatus) throws Exception {
        mvc.perform(put(SPRINT_ENDPOINT + "/" + sprintId)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"" + status + "\"}"))
                .andExpect(status().is(expectedStatus));
    }

    private Long addBacklogItem(long sprintId, String title, SprintBacklogStatus status) {
        return tx.execute(session -> {
            Sprint sprint = sprints.findById(sprintId).orElseThrow();
            SprintBacklog item = new SprintBacklog();
            item.setSprint(sprint);
            item.setProjectId(projectId);
            item.setTitle(title);
            item.setStatus(status);
            item.setPriority(SprintBacklogPriority.MEDIUM);
            item.setWorkType(SprintBacklogWorkType.TASK);
            return backlogs.saveAndFlush(item).getId();
        });
    }

    private Long addProductBacklogItem(String title) {
        return tx.execute(session -> {
            SprintBacklog item = new SprintBacklog();
            item.setProjectId(projectId);
            item.setTitle(title);
            item.setStatus(SprintBacklogStatus.TODO);
            item.setPriority(SprintBacklogPriority.MEDIUM);
            item.setWorkType(SprintBacklogWorkType.TASK);
            return backlogs.saveAndFlush(item).getId();
        });
    }
}
