package com.example.starter_project_2025.system.project.template.validation;

import com.example.starter_project_2025.system.project.template.domain.ProjectTemplate;
import com.example.starter_project_2025.system.project.template.dto.ProjectTemplateRequest;
import com.example.starter_project_2025.system.project.template.dto.TemplateTeamConstraintsRequest;
import com.example.starter_project_2025.system.project.template.exception.ProjectTemplateException;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;

@Component
public class ProjectTemplateValidator {
    public static final int MAX_CODE_NAME_LENGTH = 100;
    public static final int MAX_DESCRIPTION_LENGTH = 1000;

    public void validate(ProjectTemplateRequest request, boolean updating) {
        Map<String, List<String>> errors = new LinkedHashMap<>();
        text(errors, "code", request.code(), MAX_CODE_NAME_LENGTH);
        text(errors, "name", request.name(), MAX_CODE_NAME_LENGTH);
        text(errors, "description", request.description(), MAX_DESCRIPTION_LENGTH);
        text(errors, "category", request.category(), 255);
        if (request.technologyStack() != null && request.technologyStack().strip().length() > 2000) {
            errors.put("technologyStack", List.of("Technical stack must not exceed 2000 characters"));
        }
        if (request.parentTemplateId() != null && request.parentTemplateId() <= 0) {
            errors.put("parentTemplateId", List.of("Select an existing parent template"));
        }
        text(errors, "level", request.level(), 20);
        if (!positiveInteger(request.estimatedDurationWeeks())) {
            errors.put("estimatedDurationWeeks", List.of("Estimated duration must be a positive whole number of weeks"));
        }
        if (updating && !validVersion(request.lockVersion())) {
            errors.put("lockVersion", List.of("A valid template revision is required. Please reload the template"));
        }
        if (!errors.isEmpty()) {
            throw new ProjectTemplateException(422, "Please correct the highlighted fields", errors);
        }
    }

    public void validateModuleParent(ProjectTemplate parent) {
        if (parent != null && parent.getParentTemplateId() != null) {
            String message = "Only master templates can contain modules";
            throw new ProjectTemplateException(422, message, Map.of("parentTemplateId", List.of(message)));
        }
    }

    public void validateTeamConstraints(TemplateTeamConstraintsRequest request) {
        Map<String, List<String>> errors = new LinkedHashMap<>();
        boolean validMinimum = integer(errors, "minMembers", request.minMembers(), 1,
                "Minimum members must be a positive whole number");
        boolean validMaximum = integer(errors, "maxMembers", request.maxMembers(), 1,
                "Maximum members must be a positive whole number");
        if (validMinimum && validMaximum && request.minMembers().compareTo(request.maxMembers()) > 0) {
            String message = "Minimum members must not exceed maximum members";
            errors.put("minMembers", List.of(message));
            errors.put("maxMembers", List.of(message));
        }

        var quotas = request.roleQuotas();
        if (quotas == null) {
            errors.put("roleQuotas", List.of("Enter the minimum number for PM, BA, DEV and QA"));
        } else {
            boolean validPm = integer(errors, "roleQuotas.pm", quotas.pm(), 1, "PM quota is fixed at 1");
            if (validPm && quotas.pm().compareTo(BigDecimal.ONE) != 0) {
                errors.put("roleQuotas.pm", List.of("PM quota is fixed at 1"));
            }
            integer(errors, "roleQuotas.ba", quotas.ba(), 0, "BA minimum must be a whole number of 0 or greater");
            integer(errors, "roleQuotas.dev", quotas.dev(), 0, "DEV minimum must be a whole number of 0 or greater");
            integer(errors, "roleQuotas.qa", quotas.qa(), 0, "QA minimum must be a whole number of 0 or greater");
            boolean validRoles = Stream.of(quotas.pm(), quotas.ba(), quotas.dev(), quotas.qa())
                    .allMatch(this::nonNegativeInteger);
            if (validMaximum && validRoles) {
                long total = quotas.pm().longValueExact() + quotas.ba().longValueExact()
                        + quotas.dev().longValueExact() + quotas.qa().longValueExact();
                if (Boolean.TRUE.equals(request.allowMultiRole())) {
                    Map.of("pm", quotas.pm(), "ba", quotas.ba(), "dev", quotas.dev(), "qa", quotas.qa())
                            .forEach((role, minimum) -> {
                                if (minimum.compareTo(request.maxMembers()) > 0) {
                                    errors.put("roleQuotas." + role, List.of(
                                            "A role minimum must not exceed maximum members"));
                                }
                            });
                } else if (total > request.maxMembers().intValueExact()) {
                    errors.put("roleQuotas", List.of("Total minimum role quotas must not exceed maximum members"));
                }
            }
        }
        if (request.allowMultiRole() == null) {
            errors.put("allowMultiRole", List.of("Choose whether members can hold multiple roles"));
        }
        if (!validVersion(request.lockVersion())) {
            errors.put("lockVersion", List.of("A valid template revision is required. Please reload the template"));
        }
        if (!errors.isEmpty()) {
            throw new ProjectTemplateException(422, "Please correct the highlighted fields", errors);
        }
    }

    private boolean integer(Map<String, List<String>> errors, String field, BigDecimal value,
            int minimum, String message) {
        boolean valid = minimum == 0 ? nonNegativeInteger(value) : positiveInteger(value);
        if (!valid) errors.put(field, List.of(message));
        return valid;
    }

    private boolean nonNegativeInteger(BigDecimal value) {
        try {
            return value != null && value.intValueExact() >= 0;
        } catch (ArithmeticException exception) {
            return false;
        }
    }

    private void text(Map<String, List<String>> errors, String field, String value, int maxLength) {
        String label = Character.toUpperCase(field.charAt(0)) + field.substring(1);
        if (value == null || value.isBlank()) {
            errors.put(field, List.of(label + " is required"));
        } else if (value.strip().length() > maxLength) {
            errors.put(field, List.of(label + " must not exceed " + maxLength + " characters"));
        }
    }

    private boolean positiveInteger(BigDecimal value) {
        try {
            return value != null && value.intValueExact() > 0;
        } catch (ArithmeticException exception) {
            return false;
        }
    }

    private boolean validVersion(BigDecimal value) {
        try {
            return value != null && value.longValueExact() >= 0;
        } catch (ArithmeticException exception) {
            return false;
        }
    }
}
