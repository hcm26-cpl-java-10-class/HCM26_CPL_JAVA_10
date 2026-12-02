package com.example.starter_project_2025.system.project.template.assignment.hierarchy;

import com.example.starter_project_2025.init.SprintBacklogDataInitializer;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenService;
import com.example.starter_project_2025.system.project.*;
import com.example.starter_project_2025.system.project.milestone.domain.LatePolicyType;
import com.example.starter_project_2025.system.project.milestone.domain.Milestone;
import com.example.starter_project_2025.system.project.milestone.domain.MilestoneLifecycleStatus;
import com.example.starter_project_2025.system.project.milestone.domain.MilestoneStatus;
import com.example.starter_project_2025.system.project.milestone.submission.domain.MilestoneExecutionStatus;
import com.example.starter_project_2025.system.project.project_template_version.ProjectTemplateSnapshot;
import com.example.starter_project_2025.system.project.project_template_version.ProjectTemplateVersionStatus;
import com.example.starter_project_2025.system.project.rubric.domain.Rubric;
import com.example.starter_project_2025.system.project.rubric.domain.RubricRatingLevel;
import com.example.starter_project_2025.system.project.rubric.domain.RubricVersion;
import com.example.starter_project_2025.system.project.rubric.integration.RubricTenantIdentity;
import com.example.starter_project_2025.system.project.template.config.assignment.PublishedTemplateMilestoneBackfill;
import com.example.starter_project_2025.system.project.template.domain.ProjectTemplate;
import com.example.starter_project_2025.system.project.template.domain.ProjectTemplateStatus;
import com.example.starter_project_2025.system.project.template.domain.assignment.ProjectAssignment;
import com.example.starter_project_2025.system.project.template.domain.milestone.TemplateMilestone;
import com.example.starter_project_2025.system.project.template.domain.milestone.TemplateMilestoneChecklistItem;
import com.example.starter_project_2025.system.project.template.domain.milestone.TemplateMilestoneTimeUnit;
import com.example.starter_project_2025.system.project.template.dto.assignment.AssignmentDtos;
import com.example.starter_project_2025.system.project.template.service.assignment.AssignmentCatalogService;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.trainingclass.*;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {"app.seed.board.enabled=false", "app.seed.team-allocation.enabled=false",
        "app.task-alert.demo.enabled=false", "app.member-reminder.demo.enabled=false",
        "app.project-reports.export.worker-enabled=false", "milestone.mock.seed-enabled=false",
        "milestone.submission.mock.seed-enabled=false"})
@ActiveProfiles({"test", "artifact-real-scope"})
@AutoConfigureMockMvc
class AssignmentCatalogIntegrationTest {
    @ParameterizedTest
    @ValueSource(strings = {"/api/project-templates", "/api/project-templates/versions"})
    void hierarchicalTemplateListOrdersParentsBeforePaginationAndPreservesTheFlatDefault(String endpoint) throws Exception {
        String marker = "ORDER-" + UUID.randomUUID();
        Long[] ids = tx.execute(status -> {
            var root = ProjectTemplate.builder().tenantId(tenantId).code(marker + "-ROOT").name(marker + " Master")
                    .category("Web Application").level("INTERMEDIATE").estimatedDurationWeeks(4).build();
            em.persist(root); em.flush();
            var first = ProjectTemplate.builder().tenantId(tenantId).parentTemplate(root).code(marker + "-A")
                    .name(marker + " Module A").category("Web Application").level("INTERMEDIATE").estimatedDurationWeeks(4).build();
            var second = ProjectTemplate.builder().tenantId(tenantId).parentTemplate(root).code(marker + "-B")
                    .name(marker + " Module B").category("Web Application").level("INTERMEDIATE").estimatedDurationWeeks(4).build();
            em.persist(first); em.persist(second); em.flush();
            return new Long[]{root.getId(), first.getId(), second.getId()};
        });
        String idPath = endpoint.endsWith("/versions") ? "$.content[*].template.id" : "$.content[*].id";
        mvc.perform(get(endpoint).header("Authorization", "Bearer " + admin).param("search", marker)
                        .param("includeModules", "true").param("hierarchical", "true").param("sort", "id,desc").param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath(idPath).value(contains(ids[0].intValue(), ids[2].intValue())));
        mvc.perform(get(endpoint).header("Authorization", "Bearer " + admin).param("search", marker)
                        .param("includeModules", "true").param("hierarchical", "true").param("sort", "id,desc")
                        .param("size", "2").param("page", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath(idPath).value(contains(ids[1].intValue())));
        mvc.perform(get(endpoint).header("Authorization", "Bearer " + admin).param("search", marker)
                        .param("includeModules", "true").param("sort", "id,desc").param("size", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath(idPath).value(contains(ids[2].intValue(), ids[1].intValue())));
        mvc.perform(get(endpoint).header("Authorization", "Bearer " + student).param("hierarchical", "true"))
                .andExpect(status().isForbidden());
    }

    @Autowired MockMvc mvc;
    @Autowired EntityManager em;
    @Autowired TransactionTemplate tx;
    @Autowired RoleRepository roles;
    @Autowired UserDetailsService details;
    @Autowired RefreshTokenService tokens;
    @Autowired ObjectMapper json;
    @Autowired PublishedTemplateMilestoneBackfill milestoneBackfill;
    @MockBean SprintBacklogDataInitializer legacySeed;

    Long tenantId, classId, sessionId, teamId, leaderId, shopId, shopVersionId, cartId, analyticsId;
    UUID rubricVersionId;
    String admin, student;

    @BeforeEach
    void setup() {
        tx.executeWithoutResult(status -> {
            var tenant = Tenant.builder().code("CAT-" + UUID.randomUUID()).name("Catalogue").build();
            em.persist(tenant);
            em.flush();
            tenantId = tenant.getId();
            admin = token(user(tenant, "ADMIN", "Admin"));
            var mentor = user(tenant, "TEACHER", "Mentor");
            var learner = user(tenant, "STUDENT", "Learner");
            student = token(learner);

            var school = new TrainingClass();
            school.setTenantId(tenant.getId());
            school.setProgramId(1L);
            school.setProgramName("Java");
            school.setCode("CAT-" + UUID.randomUUID());
            school.setName("Catalogue class");
            school.setStatus(TrainingClassStatus.ONGOING);
            school.setMentorId(mentor.getId());
            em.persist(school);
            em.flush();
            classId = school.getId();

            rubricVersionId = publishedRubric(tenant.getId());

            // Master with one module: the template row is renamed after publishing, the catalogue must show the
            // published snapshot instead. A newer DRAFT version must not leak either.
            var shop = template(tenant.getId(), null, "SHOP", "Renamed in draft", ProjectTemplateStatus.ACTIVE);
            shopId = shop.getId();
            var cart = template(tenant.getId(), shop, "CART", "Cart", ProjectTemplateStatus.ACTIVE);
            cartId = cart.getId();
            var cartVersion = snapshot(cartId, "v1", ProjectTemplateVersionStatus.PUBLISHED, """
                    {"templateId":%d,"code":"CART","name":"Cart","description":"Basket and checkout",
                     "constraints":{"min_members":1,"max_members":3},
                     "milestones":[{"title":"Cart API","dueAfter":3,"dueUnit":"DAYS","mandatory":true}],"modules":[]}
                    """.formatted(cartId));
            shopVersionId = snapshot(shopId, "v2", ProjectTemplateVersionStatus.PUBLISHED, """
                    {"templateId":%d,"code":"SHOP","name":"E-commerce Platform","description":"Build an online shop.",
                     "technologyStack":"Spring Boot, React","category":"Web","level":"INTERMEDIATE",
                     "estimatedDurationWeeks":8,"constraints":{"min_members":1,"max_members":5},
                     "milestones":[{"title":"Design","description":"ERD and wireframes","dueAfter":1,"dueUnit":"WEEKS",
                       "weight":30,"mandatory":true,"checklistItems":[{"content":"ERD approved","mandatory":true}],
                       "rubricVersionId":"%s"},
                      {"title":"Demo","dueAfter":6,"dueUnit":"WEEKS","weight":70,"mandatory":true,
                       "rubricVersionId":"%s",
                       "rubricCriteria":[{"name":"Live demo","description":"Works end to end","maxScore":8},
                                         {"name":"Q&A","maxScore":2}]}],
                     "backlogItems":[{"title":"Login","description":"JWT login","suggestedRole":"DEV"}],
                     "modules":[{"templateId":%d,"versionId":%d,"code":"CART","name":"Cart",
                       "description":"Basket and checkout","constraints":{"min_members":1,"max_members":3},
                       "milestones":[{"title":"Cart API","dueAfter":3,"dueUnit":"DAYS","mandatory":true}],"modules":[]}]}
                    """.formatted(shopId, rubricVersionId, UUID.randomUUID(), cartId, cartVersion.getId())).getId();
            snapshot(shopId, "v3", ProjectTemplateVersionStatus.DRAFT, """
                    {"templateId":%d,"code":"SHOP","name":"Draft name","constraints":{"min_members":1,"max_members":5}}
                    """.formatted(shopId));

            var analytics = template(tenant.getId(), null, "DATA", "Analytics", ProjectTemplateStatus.ACTIVE);
            analyticsId = analytics.getId();
            snapshot(analyticsId, "v1", ProjectTemplateVersionStatus.PUBLISHED, """
                    {"templateId":%d,"code":"DATA","name":"Analytics Dashboard","technologyStack":"Python",
                     "category":"Data","level":"ADVANCED","constraints":{"min_members":3,"max_members":6},
                     "milestones":[],"modules":[]}
                    """.formatted(analyticsId));

            // Neither of these may appear: no published version, and a template of another tenant.
            var unpublished = template(tenant.getId(), null, "WIP", "Work in progress", ProjectTemplateStatus.ACTIVE);
            snapshot(unpublished.getId(), "v1", ProjectTemplateVersionStatus.DRAFT, """
                    {"code":"WIP","name":"Work in progress","constraints":{"min_members":1,"max_members":5}}""");
            var otherTenant = Tenant.builder().code("CAT-" + UUID.randomUUID()).name("Other").build();
            em.persist(otherTenant);
            em.flush();
            var foreign = template(otherTenant.getId(), null, "SHOP", "Foreign shop", ProjectTemplateStatus.ACTIVE);
            snapshot(foreign.getId(), "v1", ProjectTemplateVersionStatus.PUBLISHED, """
                    {"code":"SHOP","name":"Foreign shop","constraints":{"min_members":1,"max_members":5}}""");

            var session = new TeamAllocationSession();
            session.setTrainingClass(school);
            session.setStatus(TeamAllocationSessionStatus.OPEN);
            session.setMaxMembers(5);
            em.persist(session);
            em.flush();
            sessionId = session.getId();

            // One-member draft team already bound to the shop master: it is the shop's class owner.
            var team = new ProjectTeam();
            team.setTrainingClass(school);
            team.setAllocationSession(session);
            team.setTeamName("Team Alpha");
            team.setStatus(ProjectTeamStatus.DRAFT);
            team.setMaxMembers(5);
            team.setProjectTemplate(shop);
            em.persist(team);
            em.flush();
            teamId = team.getId();
            var classMember = new ClassMember();
            classMember.setTrainingClass(school);
            classMember.setUser(learner);
            classMember.setStatus(ClassMemberStatus.ACTIVE);
            em.persist(classMember);
            em.flush();
            leaderId = classMember.getId();
            var member = new ProjectMember();
            member.setTeam(team);
            member.setClassMember(classMember);
            member.setRole("PM");
            em.persist(member);
            em.flush();
        });
    }

    @Test
    void catalogueListsPublishedMastersOfTheTenantFromTheirPublishedSnapshot() throws Exception {
        mvc.perform(authorized(get(templates()), admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(AssignmentCatalogService.DEFAULT_PAGE_SIZE))
                .andExpect(jsonPath("$.categories", contains("Data", "Web")))
                .andExpect(jsonPath("$.items[*].code", contains("DATA", "SHOP")))
                .andExpect(jsonPath("$.items[1].id").value(shopId))
                .andExpect(jsonPath("$.items[1].versionId").value(shopVersionId))
                .andExpect(jsonPath("$.items[1].version").value("v2"))
                .andExpect(jsonPath("$.items[1].name").value("E-commerce Platform"))
                .andExpect(jsonPath("$.items[1].category").value("Web"))
                .andExpect(jsonPath("$.items[1].level").value("INTERMEDIATE"))
                .andExpect(jsonPath("$.items[1].estimatedDurationWeeks").value(8))
                .andExpect(jsonPath("$.items[1].technologyStack").value("Spring Boot, React"))
                .andExpect(jsonPath("$.items[1].moduleCount").value(1))
                .andExpect(jsonPath("$.items[1].milestoneCount").value(3))
                .andExpect(jsonPath("$.items[1].minMembers").value(1))
                .andExpect(jsonPath("$.items[1].maxMembers").value(5))
                .andExpect(jsonPath("$.items[1].assignedTeams", contains("Team Alpha")))
                .andExpect(jsonPath("$.items[0].assignedTeams", hasSize(0)));
    }

    @Test
    void manualAndAiFormsReadTheOriginalCategoriesFromTemplateOptions() throws Exception {
        mvc.perform(authorized(get("/api/project-templates/options"), admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categories", org.hamcrest.Matchers.hasItems("Web Application", "Mobile Application",
                        "Data Analytics", "Capstone", "Cross-functional")))
                .andExpect(jsonPath("$.categories", org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasItem("Healthcare"))));
    }

    @Test
    void catalogueSearchesFiltersSortsAndPages() throws Exception {
        mvc.perform(authorized(get(templates()).param("search", "  react "), admin))
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].id").value(shopId));
        mvc.perform(authorized(get(templates()).param("category", "web"), admin))
                .andExpect(jsonPath("$.items[*].id", contains(shopId.intValue())));
        mvc.perform(authorized(get(templates()).param("level", "advanced"), admin))
                .andExpect(jsonPath("$.items[*].id", contains(analyticsId.intValue())));
        // The only team has one member, which only the shop (1-5) accepts; analytics needs 3-6.
        mvc.perform(authorized(get(templates()).param("fit", "true"), admin))
                .andExpect(jsonPath("$.items[*].id", contains(shopId.intValue())));
        mvc.perform(authorized(get(templates()).param("fit", "true").param("teamId", "999999"), admin))
                .andExpect(jsonPath("$.total").value(0));
        mvc.perform(authorized(get(templates()).param("sort", "CODE").param("size", "1").param("page", "1"), admin))
                .andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items[*].id", contains(shopId.intValue())));
        mvc.perform(authorized(get(templates()).param("page", "5"), admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(0)));
        mvc.perform(authorized(get(templates()).param("size", "500"), admin))
                .andExpect(jsonPath("$.size").value(AssignmentCatalogService.MAX_PAGE_SIZE));
    }

    @Test
    void briefReturnsThePublishedProblemStatementIncludingModules() throws Exception {
        mvc.perform(authorized(get(templates() + "/" + shopId + "/brief").param("versionId", shopVersionId.toString()), admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.versionId").value(shopVersionId))
                .andExpect(jsonPath("$.version").value("v2"))
                .andExpect(jsonPath("$.category").value("Web"))
                .andExpect(jsonPath("$.master.name").value("E-commerce Platform"))
                .andExpect(jsonPath("$.master.description").value("Build an online shop."))
                .andExpect(jsonPath("$.master.level").value("INTERMEDIATE"))
                .andExpect(jsonPath("$.master.maxMembers").value(5))
                .andExpect(jsonPath("$.master.milestones[0].title").value("Design"))
                .andExpect(jsonPath("$.master.milestones[0].dueUnit").value("WEEKS"))
                .andExpect(jsonPath("$.master.milestones[0].weight").value(30))
                .andExpect(jsonPath("$.master.milestones[0].checklist[0].content").value("ERD approved"))
                .andExpect(jsonPath("$.master.milestones[0].rubric.name").value("Design review"))
                .andExpect(jsonPath("$.master.milestones[0].rubric.version").value("v1"))
                .andExpect(jsonPath("$.master.milestones[0].rubric.legacy").value(false))
                .andExpect(jsonPath("$.master.milestones[0].rubric.totalMaxScore").value(10))
                .andExpect(jsonPath("$.master.milestones[0].rubric.criteria[0].code").value("MODEL"))
                .andExpect(jsonPath("$.master.milestones[0].rubric.criteria[0].weight").value(60))
                .andExpect(jsonPath("$.master.milestones[0].rubric.criteria[0].ratings", hasSize(1)))
                .andExpect(jsonPath("$.master.milestones[0].rubric.criteria[1].ratings", hasSize(4)))
                .andExpect(jsonPath("$.master.milestones[0].rubric.criteria[0].ratings[0].level").value("EXCELLENT"))
                .andExpect(jsonPath("$.master.milestones[0].rubric.criteria[0].ratings[0].description").value("Fully normalized"))
                // An unknown rubric version falls back to the criteria embedded in the snapshot.
                .andExpect(jsonPath("$.master.milestones[1].rubric.legacy").value(true))
                .andExpect(jsonPath("$.master.milestones[1].rubric.totalMaxScore").value(10))
                .andExpect(jsonPath("$.master.milestones[1].rubric.criteria[*].name", contains("Live demo", "Q&A")))
                .andExpect(jsonPath("$.master.modules[0].milestones[0].rubric").doesNotExist())
                .andExpect(jsonPath("$.master.backlogItems[0].suggestedRole").value("DEV"))
                .andExpect(jsonPath("$.master.modules[0].templateId").value(cartId))
                .andExpect(jsonPath("$.master.modules[0].description").value("Basket and checkout"))
                .andExpect(jsonPath("$.master.modules[0].maxMembers").value(3))
                .andExpect(jsonPath("$.master.modules[0].milestones[*].title", containsInAnyOrder("Cart API")));
    }

    @Test
    void briefRejectsAnOutdatedVersionAndUsersWithoutAllocationRights() throws Exception {
        mvc.perform(authorized(get(templates() + "/" + shopId + "/brief").param("versionId", "999999"), admin))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PROJECT_ASSIGNMENT_VERSION_CHANGED"));
        mvc.perform(authorized(get(templates() + "/" + shopId + "/brief"), student)).andExpect(status().isForbidden());
        mvc.perform(authorized(get(templates()), student)).andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @CsvSource({"WHOLE,true", "WHOLE,false", "SPLIT,true", "SPLIT,false"})
    void assignmentRespectsMultiRoleAndPinsLegacyPmQuota(AssignmentDtos.Mode mode, boolean multiple) throws Exception {
        String savedContent = tx.execute(status -> em.find(ProjectTemplateSnapshot.class, shopVersionId).getContentJson());
        var content = (ObjectNode) json.readTree(savedContent);
        var selected = mode == AssignmentDtos.Mode.WHOLE ? content : (ObjectNode) content.path("modules").path(0);
        var constraints = selected.putObject("constraints");
        constraints.put("min_members", 1).put("max_members", 1).put("allow_multi_role", multiple);
        var quotas = constraints.putObject("role_quotas");
        // A published legacy snapshot may have allowed more than one PM.
        quotas.putObject("PM").put("min", 2).put("max", 5);
        quotas.put("BA", 1).put("DEV", 1).put("QA", 1);
        String source = content.toString();
        long version = tx.execute(status -> {
            prepareTeamForPublishing(null);
            em.find(ProjectTemplateSnapshot.class, shopVersionId).setContentJson(source);
            em.flush();
            return em.find(ProjectTeam.class, teamId).getVersion();
        });
        var edits = List.of(new AssignmentDtos.TeamRoles(teamId, version,
                List.of(new AssignmentDtos.MemberRoles(leaderId, List.of("PM", "BA", "DEV", "QA"))), leaderId));
        var request = new AssignmentDtos.Request(shopId, shopVersionId, mode,
                mode == AssignmentDtos.Mode.WHOLE ? teamId : null,
                mode == AssignmentDtos.Mode.WHOLE ? List.of() : List.of(new AssignmentDtos.ModuleTeam(cartId, teamId)), edits);
        var result = mvc.perform(authorized(post(sessionPath() + "/project-assignments"), admin)
                .header("X-Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)));
        if (multiple) {
            result.andExpect(status().isCreated());
            tx.executeWithoutResult(status -> {
                var team = em.find(ProjectTeam.class, teamId);
                assertThat(ProjectTemplateConstraints.parseRolePolicy(json, ProjectTemplateConstraints.templateFor(team))
                        .quotaFor("PM").orElseThrow()).isEqualTo(new ProjectTemplateConstraints.RoleQuota("PM", 1, 1));
                assertThat(em.createQuery("select m.role from ProjectMember m where m.team.id = :team", String.class)
                        .setParameter("team", teamId).getResultList()).containsExactly("PM,BA,DEV,QA");
            });
        } else {
            result.andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("ERR_MULTI_ROLE_NOT_ALLOWED"));
            String retainedRole = tx.execute(status -> em.createQuery("select m.role from ProjectMember m where m.team.id = :team", String.class)
                    .setParameter("team", teamId).getSingleResult());
            assertThat(retainedRole).isEqualTo("PM");
        }
        String retainedSource = tx.execute(status -> em.find(ProjectTemplateSnapshot.class, shopVersionId).getContentJson());
        assertThat(retainedSource).isEqualTo(source);
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 2})
    void newAssignmentRequiresExactlyOnePmEvenIfNoRoleEditsWereSent(int pmCount) throws Exception {
        tx.executeWithoutResult(status -> {
            prepareTeamForPublishing(null);
            var team = em.find(ProjectTeam.class, teamId);
            if (pmCount == 0) {
                em.createQuery("select m from ProjectMember m where m.team.id = :team", ProjectMember.class)
                        .setParameter("team", teamId).getSingleResult().setRole("DEV");
            } else {
                var classMember = new ClassMember();
                classMember.setTrainingClass(em.find(TrainingClass.class, classId));
                classMember.setUser(user(em.find(Tenant.class, tenantId), "STUDENT", "Second PM"));
                classMember.setStatus(ClassMemberStatus.ACTIVE);
                em.persist(classMember);
                var member = new ProjectMember();
                member.setTeam(team);
                member.setClassMember(classMember);
                member.setRole("PM");
                em.persist(member);
            }
        });
        var request = new AssignmentDtos.Request(shopId, shopVersionId, AssignmentDtos.Mode.WHOLE, teamId, List.of());
        mvc.perform(authorized(post(sessionPath() + "/project-assignments"), admin)
                .header("X-Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.message").value(
                        org.hamcrest.Matchers.containsString("PM role quota")));
    }

    private UUID publishedRubric(Long tenantId) {
        UUID actor = UUID.randomUUID();
        Instant now = Instant.parse("2026-01-01T00:00:00Z");
        Rubric rubric = Rubric.create(UUID.randomUUID(), RubricTenantIdentity.from(tenantId), "Design review", null, actor, now);
        RubricVersion version = RubricVersion.draft(UUID.randomUUID(), rubric, 1, actor, now);
        version.replaceDraft("Design review", "Graded at the design milestone", List.of(
                new RubricVersion.CriterionValue("MODEL", "Data model", "ERD quality", new BigDecimal("60.00"),
                        new BigDecimal("6.00"), 0, List.of(new RubricVersion.RatingValue(RubricRatingLevel.EXCELLENT, "Fully normalized"))),
                new RubricVersion.CriterionValue("UI", "Wireframes", null, new BigDecimal("40.00"),
                        new BigDecimal("4.00"), 1)), actor, now);
        version.publish(actor, now.plusSeconds(60));
        rubric.addVersion(version);
        em.persist(rubric);
        em.flush();
        return version.getId();
    }

    @ParameterizedTest
    @EnumSource(AssignmentDtos.Mode.class)
    void publishingStartsMasterAndModuleMilestonesFromThePublicationTime(AssignmentDtos.Mode mode) throws Exception {
        String savedContent = tx.execute(status -> em.find(ProjectTemplateSnapshot.class, shopVersionId).getContentJson());
        var content = (ObjectNode) json.readTree(savedContent);
        var masterPlan = content.withArray("milestones");
        masterPlan.remove(1);
        var masterMilestone = (ObjectNode) masterPlan.get(0);
        masterMilestone.put("dueAfter", 2);
        masterMilestone.put("weight", 100);
        masterMilestone.putObject("latePolicy").put("allowLateSubmission", true)
                .put("maxLateDays", 2).put("penaltyPerDayPercent", 5);
        var moduleMilestone = (ObjectNode) content.path("modules").path(0).path("milestones").path(0);
        moduleMilestone.put("rubricVersionId", rubricVersionId.toString());

        tx.executeWithoutResult(status -> {
            prepareTeamForPublishing(null);
            em.find(ProjectTemplateSnapshot.class, shopVersionId).setContentJson(content.toString());
        });

        var request = mode == AssignmentDtos.Mode.WHOLE
                ? new AssignmentDtos.Request(shopId, shopVersionId, mode, teamId, List.of())
                : new AssignmentDtos.Request(shopId, shopVersionId, mode, null,
                        List.of(new AssignmentDtos.ModuleTeam(cartId, teamId)));
        var assigned = mvc.perform(authorized(post(sessionPath() + "/project-assignments"), admin)
                        .header("X-Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.workspaces").isEmpty()).andReturn();
        long assignmentId = json.readTree(assigned.getResponse().getContentAsString()).path("assignmentId").asLong();
        tx.executeWithoutResult(status -> em.find(ProjectAssignment.class, assignmentId)
                .setAssignedAt(Instant.now().minus(4, ChronoUnit.DAYS)));
        assertThat(workspaceMilestones()).isEmpty();

        String key = UUID.randomUUID().toString();
        Instant beforePublish = Instant.now().minusMillis(1);
        publish(key);
        Instant publishedAt = tx.execute(status -> em.find(ProjectAssignment.class, assignmentId).getAssignedAt());
        assertThat(publishedAt).isBetween(beforePublish, Instant.now().plusMillis(1));
        assertThat(workspaceMilestones()).hasSize(2).allSatisfy(milestone -> {
            long days = milestone.getTitle().equals("Design") ? 14 : 3;
            assertPublishedMilestone(milestone, publishedAt, days);
            if (days == 14) assertThat(milestone.getLateUntil()).isEqualTo(milestone.getDeadline().plus(2, ChronoUnit.DAYS));
        });

        publish(key);
        assertThat(workspaceMilestones()).hasSize(2)
                .allSatisfy(milestone -> assertThat(milestone.scheduledStartAt()).isEqualTo(publishedAt));

        restorePreviouslyPublishedMilestones(publishedAt);
    }

    @Test
    void publishingStartsMilestonesInAnIndividuallyAssignedTemplate() throws Exception {
        tx.executeWithoutResult(status -> {
            var template = em.find(ProjectTemplate.class, analyticsId);
            template.setEstimatedDurationWeeks(6);
            prepareTeamForPublishing(template);
            var milestone = new TemplateMilestone();
            milestone.setTemplate(template);
            milestone.setTitle("Prepare dataset");
            milestone.setDueAfter(2);
            milestone.setDueUnit(TemplateMilestoneTimeUnit.WEEKS);
            milestone.setWeight(new BigDecimal("100"));
            milestone.setOrderIndex(0);
            milestone.setAllowLateSubmission(false);
            milestone.setRubricVersion(em.getReference(RubricVersion.class, rubricVersionId));
            var checklist = new TemplateMilestoneChecklistItem();
            checklist.setMilestone(milestone);
            checklist.setContent("Dataset prepared");
            checklist.setMandatory(true);
            checklist.setOrderIndex(0);
            milestone.getChecklistItems().add(checklist);
            em.persist(milestone);
        });

        Instant beforePublish = Instant.now().minusMillis(1);
        publish(UUID.randomUUID().toString());
        assertThat(workspaceMilestones()).singleElement().satisfies(milestone -> {
            assertThat(milestone.scheduledStartAt()).isBetween(beforePublish, Instant.now().plusMillis(1));
            assertPublishedMilestone(milestone, milestone.scheduledStartAt(), 14);
        });

        var publishedAt = workspaceMilestones().getFirst().getCreatedAt();
        resetMilestonesToLegacy(MilestoneStatus.PLANNED, null);
        milestoneBackfill.run(new DefaultApplicationArguments());
        assertThat(workspaceMilestones()).singleElement()
                .satisfies(milestone -> assertPublishedMilestone(milestone, publishedAt, 14));
    }

    private void restorePreviouslyPublishedMilestones(Instant publishedAt) {
        resetMilestonesToLegacy(MilestoneStatus.OPEN, MilestoneExecutionStatus.TODO);
        var module = workspaceMilestones().stream().filter(milestone -> milestone.getTitle().equals("Cart API"))
                .findFirst().orElseThrow();
        UUID manualId = tx.execute(status -> {
            var manual = Milestone.create(tenantId, module.getProjectId(), module.getTeamId(), "Manual milestone",
                    null, module.getDeadline(), true,
                    em.getReference(com.example.starter_project_2025.system.project.rubric.domain.RubricVersion.class, rubricVersionId),
                    null, LatePolicyType.NO_LATE,
                    null, null, UUID.randomUUID(), publishedAt);
            em.persist(manual);
            em.find(TeamAllocationSession.class, sessionId).setStatus(TeamAllocationSessionStatus.OPEN);
            return manual.getId();
        });
        milestoneBackfill.run(new DefaultApplicationArguments());
        assertThat(workspaceMilestones()).allSatisfy(milestone ->
                assertThat(milestone.lifecycleStatus()).isEqualTo(MilestoneLifecycleStatus.PLANNED));

        tx.executeWithoutResult(status -> em.find(TeamAllocationSession.class, sessionId)
                .setStatus(TeamAllocationSessionStatus.PUBLISHED));
        milestoneBackfill.run(new DefaultApplicationArguments());
        var restored = workspaceMilestones();
        assertThat(restored).hasSize(3).allSatisfy(milestone -> {
            if (manualId.equals(milestone.getId())) {
                assertThat(milestone.lifecycleStatus()).isEqualTo(MilestoneLifecycleStatus.PLANNED);
                assertThat(milestone.scheduledStartAt()).isNull();
            } else {
                assertPublishedMilestone(milestone, publishedAt, milestone.getTitle().equals("Design") ? 14 : 3);
            }
        });

        milestoneBackfill.run(new DefaultApplicationArguments());
        assertThat(workspaceMilestones()).extracting(Milestone::getVersion)
                .containsExactlyInAnyOrderElementsOf(restored.stream().map(Milestone::getVersion).toList());
    }

    private void resetMilestonesToLegacy(MilestoneStatus status, MilestoneExecutionStatus executionStatus) {
        tx.executeWithoutResult(ignored -> em.createQuery("""
                update Milestone m
                   set m.status = :status, m.executionStatus = :executionStatus, m.lifecycleState = :planned,
                       m.startDate = null, m.scheduledStartAt = null, m.autoStartEnabled = false
                 where m.tenantId = :tenant
                """)
                .setParameter("status", status)
                .setParameter("executionStatus", executionStatus)
                .setParameter("planned", MilestoneLifecycleStatus.PLANNED)
                .setParameter("tenant", tenantId)
                .executeUpdate());
    }

    private void prepareTeamForPublishing(ProjectTemplate template) {
        var team = em.find(ProjectTeam.class, teamId);
        team.setProjectTemplate(template);
        team.setLeaderMemberId(leaderId);
        team.setAssignedMentorId(team.getTrainingClass().getMentorId());
    }

    @Test
    void publishingAPrecreatedEmptyProjectStillCopiesTheTemplateMilestonesAndBacklog() throws Exception {
        tx.executeWithoutResult(status -> {
            var template = em.find(ProjectTemplate.class, analyticsId);
            template.setEstimatedDurationWeeks(6);
            prepareTeamForPublishing(template);
            var plan = new TemplateMilestone();
            plan.setTemplate(template);
            plan.setTitle("Prepare dataset");
            plan.setDueAfter(2);
            plan.setDueUnit(TemplateMilestoneTimeUnit.WEEKS);
            plan.setWeight(new BigDecimal("100"));
            plan.setMandatory(true);
            plan.setOrderIndex(0);
            plan.setAllowLateSubmission(false);
            plan.setRubricVersion(em.getReference(RubricVersion.class, rubricVersionId));
            var check = new TemplateMilestoneChecklistItem();
            check.setMilestone(plan);
            check.setContent("Dataset prepared");
            check.setMandatory(true);
            check.setOrderIndex(0);
            plan.getChecklistItems().add(check);
            em.persist(plan);
            var task = new com.example.starter_project_2025.system.project.template.domain.backlog.TemplateBacklogItem();
            task.setTemplate(template);
            task.setTitle("Prepare sample dataset");
            task.setDescription("Sample work item from the template");
            task.setOrderIndex(0);
            em.persist(task);
            var team = em.find(ProjectTeam.class, teamId);
            var project = new com.example.starter_project_2025.system.project.domain.Project();
            project.setTenant(em.find(Tenant.class, tenantId));
            project.setClassId(classId);
            project.setTeamId(teamId);
            project.setName("Prepared project");
            project.setCode("PREPARED-" + UUID.randomUUID());
            project.setStatus(com.example.starter_project_2025.system.project.domain.ProjectStatus.PLANNING);
            em.persist(project);
            team.setProject(project);
        });

        String key = UUID.randomUUID().toString();
        publish(key);

        assertThat(workspaceMilestones()).singleElement().satisfies(milestone ->
                assertPublishedMilestone(milestone, milestone.scheduledStartAt(), 14));
        List<String> backlogTitles = tx.execute(status -> em.createQuery("select b.title from SprintBacklog b where b.projectId = :project", String.class)
                .setParameter("project", em.find(ProjectTeam.class, teamId).getProjectId()).getResultList());
        assertThat(backlogTitles).containsExactly("Prepare sample dataset");
        publish(key);
        assertThat(workspaceMilestones()).hasSize(1);
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 4})
    void publishingFourModulesCopiesMilestonesAndBacklogForEveryAssignedTeam(int teamCount) throws Exception {
        var mappings = tx.execute(status -> {
            var school = em.find(TrainingClass.class, classId);
            var session = em.find(TeamAllocationSession.class, sessionId);
            var tenant = em.find(Tenant.class, tenantId);
            var selectedTeams = new java.util.ArrayList<ProjectTeam>();
            prepareTeamForPublishing(em.find(ProjectTemplate.class, shopId));
            var first = em.find(ProjectTeam.class, teamId);
            first.setProjectTemplate(null);
            selectedTeams.add(first);
            for (int i = 1; i < teamCount; i++) {
                var team = new ProjectTeam();
                team.setTrainingClass(school);
                team.setAllocationSession(session);
                team.setTeamName("Team " + (i + 1));
                team.setStatus(ProjectTeamStatus.DRAFT);
                team.setMaxMembers(5);
                team.setAssignedMentorId(school.getMentorId());
                em.persist(team);
                var member = new ClassMember();
                member.setTrainingClass(school);
                member.setUser(user(tenant, "STUDENT", "Member " + (i + 1)));
                member.setStatus(ClassMemberStatus.ACTIVE);
                em.persist(member);
                em.flush();
                var roster = new ProjectMember();
                roster.setTeam(team);
                roster.setClassMember(member);
                roster.setRole("PM");
                em.persist(roster);
                team.setLeaderMemberId(member.getId());
                selectedTeams.add(team);
            }
            ObjectNode content;
            try { content = (ObjectNode) json.readTree(em.find(ProjectTemplateSnapshot.class, shopVersionId).getContentJson()); }
            catch (Exception error) { throw new IllegalStateException(error); }
            var masterPlan = content.withArray("milestones");
            masterPlan.remove(1);
            ((ObjectNode) masterPlan.get(0)).put("weight", 100);
            var children = content.putArray("modules");
            var result = new java.util.ArrayList<AssignmentDtos.ModuleTeam>();
            for (int i = 0; i < 4; i++) {
                var module = template(tenantId, em.find(ProjectTemplate.class, shopId), "MODULE-" + i,
                        "Module " + (i + 1), ProjectTemplateStatus.ACTIVE);
                var child = json.createObjectNode();
                child.put("templateId", module.getId());
                child.put("code", module.getCode());
                child.put("name", module.getName());
                child.putObject("constraints").put("min_members", 1).put("max_members", 5);
                child.putArray("milestones").addObject().put("title", "Milestone module " + (i + 1))
                        .put("dueAfter", 3).put("dueUnit", "DAYS").put("mandatory", true)
                        .put("rubricVersionId", rubricVersionId.toString());
                child.putArray("backlogItems").addObject().put("title", "Backlog module " + (i + 1));
                child.putArray("modules");
                var version = snapshot(module.getId(), "v1", ProjectTemplateVersionStatus.PUBLISHED, child.toString());
                child.put("versionId", version.getId());
                children.add(child);
                result.add(new AssignmentDtos.ModuleTeam(module.getId(), selectedTeams.get(i % teamCount).getId()));
            }
            em.find(ProjectTemplateSnapshot.class, shopVersionId).setContentJson(content.toString());
            return result;
        });
        var request = new AssignmentDtos.Request(shopId, shopVersionId, AssignmentDtos.Mode.SPLIT, null, mappings);
        mvc.perform(authorized(post(sessionPath() + "/project-assignments"), admin)
                        .header("X-Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(request)))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.workspaces").isEmpty());

        publish(UUID.randomUUID().toString());

        tx.executeWithoutResult(status -> {
            var workspaces = em.createQuery("select w from Workspace w where w.tenant.id = :tenant", com.example.starter_project_2025.system.project.workspace.domain.Workspace.class)
                    .setParameter("tenant", tenantId).getResultList();
            assertThat(workspaces).hasSize(teamCount);
            for (var workspace : workspaces) {
                var assigned = em.createQuery("select a.project.id from TeamSubprojectAssignment a where a.workspaceId = :workspace and a.isActive = true", Long.class)
                        .setParameter("workspace", workspace.getId()).getResultList();
                assertThat(assigned).hasSize(4 / teamCount);
                assertThat(em.createQuery("select m from Milestone m where m.projectId in :projects", Milestone.class)
                        .setParameter("projects", assigned).getResultList()).hasSize(4 / teamCount)
                        .allSatisfy(milestone -> assertThat(milestone.getTeamId()).isEqualTo(workspace.getTeam().getId()));
                assertThat(em.createQuery("select b.title from SprintBacklog b where b.projectId in :projects", String.class)
                        .setParameter("projects", assigned).getResultList()).hasSize(4 / teamCount);
            }
        });
    }

    private void publish(String key) throws Exception {
        mvc.perform(authorized(post(sessionPath() + "/publish-session"), admin).header("X-Idempotency-Key", key))
                .andExpect(status().isOk()).andExpect(jsonPath("$.failedItems").isEmpty())
                .andExpect(jsonPath("$.succeededItems[0]").value(teamId));
    }

    private List<Milestone> workspaceMilestones() {
        return tx.execute(status -> em.createQuery("select m from Milestone m where m.tenantId = :tenant", Milestone.class)
                .setParameter("tenant", tenantId).getResultList());
    }

    private void assertPublishedMilestone(Milestone milestone, Instant publishedAt, long days) {
        assertThat(milestone.lifecycleStatus()).isEqualTo(MilestoneLifecycleStatus.IN_PROGRESS);
        assertThat(milestone.getExecutionStatus()).isEqualTo(MilestoneExecutionStatus.IN_PROGRESS);
        assertThat(milestone.scheduledStartAt()).isEqualTo(publishedAt);
        assertThat(milestone.getDeadline()).isEqualTo(publishedAt.plus(days, ChronoUnit.DAYS));
    }

    private String sessionPath() {
        return "/api/v1/classes/" + classId + "/allocation-sessions/" + sessionId;
    }

    private String templates() {
        return sessionPath() + "/project-assignments/templates";
    }

    private MockHttpServletRequestBuilder authorized(MockHttpServletRequestBuilder request, String token) {
        return request.header("Authorization", "Bearer " + token);
    }

    private User user(Tenant tenant, String role, String label) {
        var user = new User();
        user.setEmail(UUID.randomUUID() + "@catalogue.test");
        user.setPasswordHash("unused");
        user.setFirstName(label);
        user.setLastName("Test");
        user.setUserCode("C-" + UUID.randomUUID());
        user.setTenant(tenant);
        user.setRoles(new HashSet<>(Set.of(roles.findByName(role).orElseThrow())));
        em.persist(user);
        em.flush();
        return user;
    }

    private String token(User user) {
        var principal = details.loadUserByUsername(user.getEmail());
        return tokens.generateAccessToken(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private ProjectTemplate template(Long tenantId, ProjectTemplate parent, String code, String name, ProjectTemplateStatus status) {
        var template = new ProjectTemplate();
        template.setTenantId(tenantId);
        template.setParentTemplate(parent);
        template.setCode(code);
        template.setName(name);
        template.setStatus(status);
        template.setConstraintsJson("{\"min_members\":1,\"max_members\":5}");
        em.persist(template);
        em.flush();
        return template;
    }

    private ProjectTemplateSnapshot snapshot(Long templateId, String version, ProjectTemplateVersionStatus status, String content) {
        var snapshot = new ProjectTemplateSnapshot();
        snapshot.setTemplateId(templateId);
        snapshot.setVersion(version);
        snapshot.setStatus(status);
        snapshot.setContentJson(content);
        em.persist(snapshot);
        em.flush();
        return snapshot;
    }
}
