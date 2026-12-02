package com.example.starter_project_2025.system.project.template.service;

import com.example.starter_project_2025.system.project.template.dto.TemplateCategoryRequest;
import com.example.starter_project_2025.system.project.template.dto.TemplateCategoryResponse;
import com.example.starter_project_2025.system.project.template.exception.ProjectTemplateException;
import com.example.starter_project_2025.system.project.template.repository.TemplateCategoryRepository;
import com.example.starter_project_2025.system.project.template.repository.TemplateCategoryRepository.Category;
import com.example.starter_project_2025.system.rbac.user.User;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TemplateCategoryService {
    private final TemplateCategoryRepository categories;
    private final ProjectTemplateAccessService access;

    public Page<TemplateCategoryResponse> getPage(String search, String source, Pageable pageable) {
        User user = requireManager("READ");
        if (source != null && !List.of("TENANT", "SHARED", "IN_USE").contains(source)) {
            throw invalid("Select an available category source");
        }
        String term = search == null ? "" : search.strip().toLowerCase(Locale.ROOT);
        Comparator<Category> order = null;
        for (var sort : pageable.getSort()) {
            Comparator<Category> next = switch (sort.getProperty()) {
                case "name" -> Comparator.comparing(Category::name, String.CASE_INSENSITIVE_ORDER);
                case "source" -> Comparator.comparing(Category::source);
                case "templateCount" -> Comparator.comparingLong(Category::templateCount);
                default -> throw invalid("Select an available category sort field");
            };
            if (sort.isDescending()) next = next.reversed();
            order = order == null ? next : order.thenComparing(next);
        }
        Comparator<Category> byName = Comparator.comparing(Category::name, String.CASE_INSENSITIVE_ORDER)
                .thenComparing(Category::name);
        var rows = categories.findAll(user.getTenantId()).stream()
                .filter(row -> row.name().toLowerCase(Locale.ROOT).contains(term))
                .filter(row -> source == null || source.equals(row.source()))
                .sorted(order == null ? byName : order.thenComparing(byName)).toList();
        var content = rows.stream().skip(pageable.getOffset()).limit(pageable.getPageSize())
                .map(row -> response(row, user)).toList();
        return new PageImpl<>(content, pageable, rows.size());
    }

    @Transactional
    public TemplateCategoryResponse create(TemplateCategoryRequest request) {
        User user = requireManager("CREATE");
        String name = name(request == null ? null : request.name());
        categories.lockTenant(user.getTenantId());
        ensureUnique(user.getTenantId(), name, null);
        categories.insert(user.getTenantId(), name);
        return response(new Category(name, "TENANT", 0), user);
    }

    @Transactional
    public TemplateCategoryResponse update(String original, TemplateCategoryRequest request) {
        User user = requireManager("UPDATE");
        String name = name(request == null ? null : request.name());
        categories.lockTenant(user.getTenantId());
        Category category = editable(user.getTenantId(), original);
        ensureUnique(user.getTenantId(), name, category.name());
        if (categories.rename(user.getTenantId(), category.name(), name) != 1) throw stale();
        return response(new Category(name, "TENANT", 0), user);
    }

    @Transactional
    public void delete(String name) {
        User user = requireManager("DELETE");
        categories.lockTenant(user.getTenantId());
        Category category = editable(user.getTenantId(), name);
        if (categories.delete(user.getTenantId(), category.name()) != 1) throw stale();
    }

    private User requireManager(String action) {
        User user = access.requireUser("CATEGORY_" + action);
        boolean manager = user.getRoles().stream().anyMatch(role -> Boolean.TRUE.equals(role.getIsActive())
                && ("ADMIN".equals(role.getName()) || "PROGRAM_MANAGER".equals(role.getName())));
        if (!manager) throw new AccessDeniedException("Only Admin and Program Manager can manage template categories");
        return user;
    }

    private Category editable(Long tenantId, String name) {
        Category category = categories.findAll(tenantId).stream().filter(row -> row.name().equals(name)).findFirst()
                .orElseThrow(() -> new ProjectTemplateException(404, "Category was not found in your tenant", Map.of()));
        if (!"TENANT".equals(category.source())) {
            throw new AccessDeniedException("Shared and legacy categories are read-only");
        }
        if (!category.editable()) {
            throw ProjectTemplateException.conflict("This category is used by existing templates and cannot be renamed or deleted");
        }
        return category;
    }

    private void ensureUnique(Long tenantId, String name, String original) {
        if (categories.findAll(tenantId).stream().anyMatch(row -> !row.name().equals(original)
                && row.name().equalsIgnoreCase(name))) {
            throw new ProjectTemplateException(409, "Category already exists", Map.of("name", List.of("Use a different category name")));
        }
    }

    private String name(String value) {
        String name = value == null ? "" : value.strip();
        if (name.isEmpty() || name.length() > 255 || name.chars().anyMatch(Character::isISOControl)) {
            throw invalid("Enter a category name from 1 to 255 characters without control characters");
        }
        return name;
    }

    private TemplateCategoryResponse response(Category row, User user) {
        return new TemplateCategoryResponse(row.name(), row.source(), row.templateCount(),
                row.editable() && access.can(user, "CATEGORY_UPDATE"),
                row.editable() && access.can(user, "CATEGORY_DELETE"));
    }

    private ProjectTemplateException invalid(String message) {
        return new ProjectTemplateException(422, message, Map.of("name", List.of(message)));
    }

    private ProjectTemplateException stale() {
        return ProjectTemplateException.conflict("Category has changed. Reload the list before trying again");
    }
}
