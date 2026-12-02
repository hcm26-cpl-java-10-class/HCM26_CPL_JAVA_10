package com.example.starter_project_2025.system.project.template;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.project.template.controller.TemplateCategoryController;
import com.example.starter_project_2025.system.project.template.exception.ProjectTemplateExceptionHandler;
import com.example.starter_project_2025.system.project.template.repository.ProjectTemplateRepository;
import com.example.starter_project_2025.system.project.template.repository.TemplateCategoryRepository;
import com.example.starter_project_2025.system.project.template.service.ProjectTemplateAccessService;
import com.example.starter_project_2025.system.project.template.service.ProjectTemplateCatalog;
import com.example.starter_project_2025.system.project.template.service.TemplateCategoryService;
import com.example.starter_project_2025.system.project.tenant.Tenant;
import com.example.starter_project_2025.system.project.tenant.TenantRepository;
import com.example.starter_project_2025.system.project.trainingclass.UserDataScopeRepository;
import com.example.starter_project_2025.system.rbac.permission.Permission;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.test.context.web.WebAppConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

@SpringJUnitConfig(TemplateCategoryIntegrationTest.Config.class)
@WebAppConfiguration
class TemplateCategoryIntegrationTest {
    private static final String PATH = "/api/project-template-categories";
    @Autowired WebApplicationContext context;
    @Autowired JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired TenantRepository tenants;
    @Autowired UserDataScopeRepository scopes;
    private MockMvc mvc;
    private User user;

    @BeforeEach
    void setup() {
        reset(users, tenants, scopes);
        jdbc.execute("CREATE TABLE IF NOT EXISTS tenants (tenant_id BIGINT PRIMARY KEY)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS project_templates (id BIGINT PRIMARY KEY, tenant_id BIGINT, category VARCHAR(255), is_active BOOLEAN)");
        jdbc.execute("CREATE TABLE IF NOT EXISTS project_template_catalog (option_kind VARCHAR(10), tenant_scope_id BIGINT, option_value VARCHAR(255), label VARCHAR(255), sort_order INT, PRIMARY KEY(option_kind, tenant_scope_id, option_value))");
        jdbc.update("DELETE FROM project_templates");
        jdbc.update("DELETE FROM project_template_catalog");
        jdbc.update("DELETE FROM tenants");
        jdbc.update("INSERT INTO tenants VALUES (1), (2)");
        jdbc.update("INSERT INTO project_template_catalog VALUES ('DOMAIN', 0, 'Web Application', 'Web Application', 10), ('LEVEL', 0, 'BEGINNER', 'Beginner', 10), ('DOMAIN', 2, 'Other tenant', 'Other tenant', 0)");
        when(tenants.findById(1L)).thenReturn(Optional.of(Tenant.builder().id(1L).isActive(true).active(true).build()));
        when(scopes.existsByUser_IdAndTenantIdAndScopeTypeAndTargetIdAndIsActiveTrue(anyLong(), anyLong(), any(), anyLong())).thenReturn(true);
        signIn("PROGRAM_MANAGER", Set.of("READ", "CREATE", "UPDATE", "DELETE"));
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @AfterEach
    void clearAuthentication() { SecurityContextHolder.clearContext(); }

    private void signIn(String roleName, Set<String> actions) {
        var permissions = new HashSet<Permission>();
        actions.forEach(action -> permissions.add(Permission.builder().name("PROJECT_TEMPLATE_CATEGORY_" + action).isActive(true).build()));
        Role role = Role.builder().name(roleName).isActive(true).permissions(permissions).build();
        user = User.builder().id(101L).tenantId(1L).isActive(true).locked(false).roles(Set.of(role)).build();
        when(users.findById(101L)).thenReturn(Optional.of(user));
        var principal = UserPrincipal.fromUser(user);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private void addCategory(String name) {
        jdbc.update("INSERT INTO project_template_catalog VALUES ('DOMAIN', 1, ?, ?, 0)", name, name);
    }

    @Test
    void createsCategoryAndExistingCatalogImmediatelySuppliesItToBothTemplateForms() throws Exception {
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"  Games / AR & VR  \"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.name").value("Games / AR & VR"))
                .andExpect(jsonPath("$.canEdit").value(true));
        var templates = mock(ProjectTemplateRepository.class);
        when(templates.findCategories(1L)).thenReturn(List.of());
        assertThat(new ProjectTemplateCatalog(jdbc, templates).domains(1L))
                .containsExactly("Games / AR & VR", "Web Application");
        assertThat(new ProjectTemplateCatalog(jdbc, templates).domains(2L)).doesNotContain("Games / AR & VR");
    }

    @Test
    void renamesAndDeletesOnlyUnusedTenantCategoriesIncludingReservedUrlCharacters() throws Exception {
        addCategory("Games / AR & VR");
        mvc.perform(put(PATH).param("name", "Games / AR & VR").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Game Development\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Game Development"));
        mvc.perform(delete(PATH).param("name", "Game Development")).andExpect(status().isNoContent());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_template_catalog WHERE tenant_scope_id = 1", Integer.class)).isZero();
    }

    @Test
    void rejectsDuplicateAndInvalidNamesWithoutChangingCatalog() throws Exception {
        addCategory("Games");
        for (String name : List.of("web application", "GAMES", " games ")) {
            mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"" + name + "\"}"))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.errors.name").exists());
        }
        for (String body : List.of("{}", "{\"name\":\"   \"}", "{\"name\":\"bad\\nname\"}", "{\"name\":\"" + "x".repeat(256) + "\"}")) {
            mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isUnprocessableEntity());
        }
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM project_template_catalog WHERE tenant_scope_id = 1", Integer.class)).isEqualTo(1);
    }

    @Test
    void protectsSharedDefaultsAndCategoriesUsedByArchivedTemplates() throws Exception {
        addCategory("Games");
        jdbc.update("INSERT INTO project_templates VALUES (1, 1, 'Games', FALSE)");
        mvc.perform(put(PATH).param("name", "Games").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Other\"}"))
                .andExpect(status().isConflict());
        mvc.perform(delete(PATH).param("name", "Games")).andExpect(status().isConflict());
        mvc.perform(delete(PATH).param("name", "Web Application")).andExpect(status().isForbidden());
        mvc.perform(get(PATH).param("search", "Games")).andExpect(jsonPath("$.content[0].templateCount").value(1))
                .andExpect(jsonPath("$.content[0].canDelete").value(false));
        assertThat(jdbc.queryForObject("SELECT category FROM project_templates WHERE id = 1", String.class)).isEqualTo("Games");
    }

    @Test
    void hidesOtherTenantDataAndPreservesLegacyValues() throws Exception {
        jdbc.update("INSERT INTO project_templates VALUES (1, 1, 'Legacy category', TRUE), (2, 2, 'Private category', TRUE)");
        mvc.perform(get(PATH)).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].source").value("IN_USE"));
        mvc.perform(delete(PATH).param("name", "Other tenant")).andExpect(status().isNotFound());
        mvc.perform(put(PATH).param("name", "Private category").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Stolen\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Owned\",\"tenantId\":2,\"source\":\"SHARED\"}"))
                .andExpect(status().isCreated());
        assertThat(jdbc.queryForObject("SELECT tenant_scope_id FROM project_template_catalog WHERE option_value = 'Owned'", Long.class)).isEqualTo(1L);
    }

    @Test
    void searchesFiltersAndSortsEntireResultBeforePagination() throws Exception {
        for (int i = 0; i < 25; i++) addCategory("Category %02d".formatted(i));
        mvc.perform(get(PATH).param("search", "Category").param("source", "TENANT").param("sort", "name,desc")
                        .param("page", "1").param("size", "10"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(25))
                .andExpect(jsonPath("$.totalPages").value(3)).andExpect(jsonPath("$.content[0].name").value("Category 14"))
                .andExpect(jsonPath("$.content[9].name").value("Category 05"));
        jdbc.update("INSERT INTO project_templates VALUES (1, 1, 'Category 02', TRUE), (2, 1, 'Category 02', FALSE)");
        mvc.perform(get(PATH).param("sort", "templateCount,desc").param("size", "1"))
                .andExpect(jsonPath("$.content[0].name").value("Category 02"));
    }

    @Test
    void rejectsUnsupportedFiltersAndSorts() throws Exception {
        mvc.perform(get(PATH).param("source", "OTHER")).andExpect(status().isUnprocessableEntity());
        mvc.perform(get(PATH).param("sort", "tenantId,desc")).andExpect(status().isUnprocessableEntity());
        mvc.perform(get(PATH).param("size", "101")).andExpect(status().isUnprocessableEntity());
    }

    @Test
    void requiresPermissionForEachDirectApiOperation() throws Exception {
        signIn("PROGRAM_MANAGER", Set.of("READ"));
        mvc.perform(get(PATH)).andExpect(status().isOk());
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Games\"}")).andExpect(status().isForbidden());
        mvc.perform(put(PATH).param("name", "Games").contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Other\"}")).andExpect(status().isForbidden());
        mvc.perform(delete(PATH).param("name", "Games")).andExpect(status().isForbidden());
    }

    @Test
    void rejectsTeacherAndStudentEvenWithCategoryAuthorities() throws Exception {
        for (String role : List.of("TEACHER", "STUDENT", "MENTOR")) {
            signIn(role, Set.of("READ", "CREATE", "UPDATE", "DELETE"));
            mvc.perform(get(PATH)).andExpect(status().isForbidden());
            mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Games\"}")).andExpect(status().isForbidden());
        }
    }

    @Test
    void rejectsMissingTenantScopeAndInactiveAccounts() throws Exception {
        when(scopes.existsByUser_IdAndTenantIdAndScopeTypeAndTargetIdAndIsActiveTrue(anyLong(), anyLong(), any(), anyLong())).thenReturn(false);
        mvc.perform(get(PATH)).andExpect(status().isForbidden());
        signIn("ADMIN", Set.of("READ"));
        mvc.perform(get(PATH)).andExpect(status().isOk());
        user.setIsActive(false);
        mvc.perform(get(PATH)).andExpect(status().isForbidden());
    }

    @Test
    void requiresAuthentication() throws Exception {
        SecurityContextHolder.clearContext();
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
    }

    @Configuration
    @EnableWebMvc
    @EnableMethodSecurity
    @org.springframework.data.web.config.EnableSpringDataWebSupport
    @EnableTransactionManagement
    @Import({TemplateCategoryController.class, TemplateCategoryService.class, TemplateCategoryRepository.class,
            ProjectTemplateAccessService.class, ProjectTemplateExceptionHandler.class})
    static class Config {
        @Bean DataSource dataSource() { return new DriverManagerDataSource("jdbc:h2:mem:template_category_test;DB_CLOSE_DELAY=-1", "sa", ""); }
        @Bean JdbcTemplate jdbcTemplate(DataSource source) { return new JdbcTemplate(source); }
        @Bean PlatformTransactionManager transactionManager(DataSource source) { return new DataSourceTransactionManager(source); }
        @Bean UserRepository users() { return mock(UserRepository.class); }
        @Bean TenantRepository tenants() { return mock(TenantRepository.class); }
        @Bean UserDataScopeRepository scopes() { return mock(UserDataScopeRepository.class); }
    }
}
