package com.example.starter_project_2025.system.project.template;

import com.example.starter_project_2025.system.project.ProjectTemplateConstraints;
import com.example.starter_project_2025.system.project.project_template_version.ProjectTemplateSnapshotRepository;
import com.example.starter_project_2025.system.project.template.domain.ProjectTemplate;
import com.example.starter_project_2025.system.project.template.dto.TemplateTeamConstraintsRequest;
import com.example.starter_project_2025.system.project.template.exception.ProjectTemplateException;
import com.example.starter_project_2025.system.project.template.mapper.TemplateTeamConstraintsMapper;
import com.example.starter_project_2025.system.project.template.repository.ProjectTemplateRepository;
import com.example.starter_project_2025.system.project.template.service.assignment.AssignmentTemplateReader;
import com.example.starter_project_2025.system.project.template.validation.ProjectTemplateValidator;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.mock;

class TemplateTeamRoleConstraintsTest {
    private final ProjectTemplateValidator validator = new ProjectTemplateValidator();
    private final ObjectMapper json = new ObjectMapper();

    private TemplateTeamConstraintsRequest request(String pm, int dev, boolean multiple) {
        return new TemplateTeamConstraintsRequest(BigDecimal.valueOf(3), BigDecimal.valueOf(3),
                new TemplateTeamConstraintsRequest.RoleQuotas(new BigDecimal(pm), BigDecimal.ONE,
                        BigDecimal.valueOf(dev), BigDecimal.ONE), multiple, BigDecimal.ZERO);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "2", "-1", "1.5"})
    void pmCannotBeChangedEvenThroughDirectApiInput(String pm) {
        assertThatThrownBy(() -> validator.validateTeamConstraints(request(pm, 1, true)))
                .isInstanceOfSatisfying(ProjectTemplateException.class,
                        exception -> assertThat(exception.getErrors()).containsKey("roleQuotas.pm"));
    }

    @Test
    void overlappingRoleQuotasAreAllowedWhenMultipleRolesAreEnabled() {
        assertThatCode(() -> validator.validateTeamConstraints(request("1", 2, true))).doesNotThrowAnyException();
    }

    @Test
    void singleRoleStillRequiresEnoughPeopleForAllRequiredRoles() {
        assertThatThrownBy(() -> validator.validateTeamConstraints(request("1", 2, false)))
                .isInstanceOfSatisfying(ProjectTemplateException.class,
                        exception -> assertThat(exception.getErrors()).containsKey("roleQuotas"));
    }

    @Test
    void multipleRolesDoNotAllowOnePersonToFillTheSameRoleTwice() {
        assertThatThrownBy(() -> validator.validateTeamConstraints(request("1", 4, true)))
                .isInstanceOfSatisfying(ProjectTemplateException.class,
                        exception -> assertThat(exception.getErrors()).containsKey("roleQuotas.dev"));
    }

    @Test
    void savingConstraintsPinsBothPmBoundsAndPreservesOtherConfiguration() throws Exception {
        var mapper = new TemplateTeamConstraintsMapper(json);
        String original = """
                {"custom":"preserved","role_quotas":{"PM":{"min":2,"max":5,"note":"keep"},
                "DEV":{"min":1,"max":3}}}
                """;
        String saved = mapper.write(original, request("1", 2, true));
        var tree = json.readTree(saved);
        assertThat(tree.path("custom").asText()).isEqualTo("preserved");
        assertThat(tree.path("role_quotas").path("PM").path("min").asInt()).isEqualTo(1);
        assertThat(tree.path("role_quotas").path("PM").path("max").asInt()).isEqualTo(1);
        assertThat(tree.path("role_quotas").path("PM").path("note").asText()).isEqualTo("keep");
        assertThat(mapper.read(saved).roleQuotas().pm()).isEqualTo(1);
        var template = ProjectTemplate.builder().constraintsJson(saved).build();
        assertThat(ProjectTemplateConstraints.parseRolePolicy(json, template).quotaFor("PM").orElseThrow().max()).isEqualTo(1);
        assertThat(original).contains("\"min\":2");
    }

    @Test
    void assigningAnOlderSnapshotUsesOnePmWithoutChangingTheSnapshot() throws Exception {
        var reader = new AssignmentTemplateReader(mock(ProjectTemplateRepository.class),
                mock(ProjectTemplateSnapshotRepository.class), json);
        var content = json.createObjectNode();
        content.set("constraints", json.readTree("""
                {"min_members":1,"max_members":3,"allow_multi_role":true,
                 "role_quotas":{"PM":{"min":2,"max":5},"DEV":2}}
                """));
        String before = content.toString();
        var policy = reader.roles(new AssignmentTemplateReader.Node(1L, 2L, "v1", content, List.of()));
        assertThat(policy.allowMultiRole()).isTrue();
        assertThat(policy.quotaFor("PM").orElseThrow()).isEqualTo(new ProjectTemplateConstraints.RoleQuota("PM", 1, 1));
        assertThat(policy.quotaFor("DEV").orElseThrow().min()).isEqualTo(2);
        assertThat(content.toString()).isEqualTo(before);
    }
}
