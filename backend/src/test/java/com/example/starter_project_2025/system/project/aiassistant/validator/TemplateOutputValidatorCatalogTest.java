package com.example.starter_project_2025.system.project.aiassistant.validator;

import com.example.starter_project_2025.system.project.aiassistant.dto.response.output.GeneratedTemplateOutput;
import com.example.starter_project_2025.system.project.aiassistant.dto.response.output.ProjectTemplateOutput;
import com.example.starter_project_2025.system.project.aiassistant.dto.response.output.TeamConstraintsOutput;
import com.example.starter_project_2025.system.project.aiassistant.dto.response.output.MilestoneOutput;
import com.example.starter_project_2025.system.project.aiassistant.dto.response.output.ChecklistItemOutput;
import com.example.starter_project_2025.system.project.aiassistant.dto.response.output.RubricCriterionOutput;
import com.example.starter_project_2025.system.project.aiassistant.dto.response.output.RubricRatingOutput;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;

class TemplateOutputValidatorCatalogTest {

    private final TemplateOutputValidator validator = new TemplateOutputValidator();

    @Test
    void rejectsUnavailableCategoryAndLevelWithActionableValidation() {
        GeneratedTemplateOutput output = output("Healthcare Management System", "Beginner");

        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> validator.validate(output,
                        List.of("Web Application", "Capstone"),
                        List.of("BEGINNER", "INTERMEDIATE", "ADVANCED")));

        assertTrue(exception.getMessage().contains("Project category 'Healthcare Management System'"));
        assertTrue(exception.getMessage().contains("Web Application"));
        assertTrue(exception.getMessage().contains("Project level 'Beginner'"));
        assertTrue(exception.getMessage().contains("BEGINNER"));
    }

    @Test
    void doesNotReportCatalogErrorsForCategoryAndLevelThatMatchAvailableOptions() {
        GeneratedTemplateOutput output = output("Web Application", "ADVANCED");

        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> validator.validateForReview(output,
                        List.of("Web Application", "Capstone"),
                        List.of("BEGINNER", "INTERMEDIATE", "ADVANCED")));

        assertFalse(exception.getMessage().contains("Project category"));
        assertFalse(exception.getMessage().contains("Project level"));
    }

    @Test
    void multiRoleAllowsOnePersonToCoverSeveralDistinctRoles() {
        assertDoesNotThrow(() -> validator.validateForReview(completeOutput(1, 2, true)));
    }

    @Test
    void singleRoleRejectsTooManyRequiredRolesForTheTeam() {
        var exception = assertThrows(IllegalArgumentException.class,
                () -> validator.validateForReview(completeOutput(1, 2, false)));
        assertTrue(exception.getMessage().contains("Total role quotas must not exceed maximum team members"));
    }

    @Test
    void aiCannotSetMultiplePmsOrDemandMorePeopleForOneRoleThanTheTeamCanHave() {
        for (int pm : new int[]{0, 2}) {
            var exception = assertThrows(IllegalArgumentException.class,
                    () -> validator.validateForReview(completeOutput(pm, 2, true)));
            assertTrue(exception.getMessage().contains("PM quota is fixed at 1"));
        }
        var exception = assertThrows(IllegalArgumentException.class,
                () -> validator.validateForReview(completeOutput(1, 4, true)));
        assertTrue(exception.getMessage().contains("Each role minimum must not exceed maximum team members"));
    }

    private GeneratedTemplateOutput completeOutput(int pm, int dev, boolean multiple) {
        var ratings = List.of("EXCELLENT", "GOOD", "FAIR", "NOT_MET").stream()
                .map(level -> new RubricRatingOutput(level, "Evidence for " + level)).toList();
        var rubric = new RubricCriterionOutput("DEMO", "Demo", "Working project", new BigDecimal("100"),
                new BigDecimal("100"), 0, ratings);
        var milestone = new MilestoneOutput("Final demo", "Show the project", 4, "WEEKS", new BigDecimal("100"),
                true, 1, false, null, null, List.of(new ChecklistItemOutput("Working demo", true, 1)), List.of(rubric));
        return new GeneratedTemplateOutput(output("Web Application", "ADVANCED").projectTemplate(),
                new TeamConstraintsOutput(3, 3, new TeamConstraintsOutput.RoleQuotasOutput(pm, 1, dev, 1), multiple),
                List.of(milestone), List.of(), List.of(), List.of());
    }

    private GeneratedTemplateOutput output(String category, String level) {
        return new GeneratedTemplateOutput(
                new ProjectTemplateOutput(
                        "CLINIC_APP", "Clinic App", "Clinic appointment system",
                        "Java", category, level, 8),
                null,
                null,
                null,
                null,
                null);
    }
}
