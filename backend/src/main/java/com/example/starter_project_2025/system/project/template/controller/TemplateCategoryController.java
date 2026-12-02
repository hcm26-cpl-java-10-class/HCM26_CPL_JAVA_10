package com.example.starter_project_2025.system.project.template.controller;

import com.example.starter_project_2025.init.annotation.ResourceMenu;
import com.example.starter_project_2025.system.project.template.dto.TemplateCategoryRequest;
import com.example.starter_project_2025.system.project.template.dto.TemplateCategoryResponse;
import com.example.starter_project_2025.system.project.template.exception.ProjectTemplateException;
import com.example.starter_project_2025.system.project.template.service.TemplateCategoryService;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/project-template-categories")
@RequiredArgsConstructor
@ResourceMenu(title = "Project Template Categories", group = "System Management", icon = "tag",
        url = "/project-template-categories", order = 3, permission = "PROJECT_TEMPLATE_CATEGORY_READ")
public class TemplateCategoryController {
    private final TemplateCategoryService service;

    @GetMapping
    @PreAuthorize("hasAuthority('PROJECT_TEMPLATE_CATEGORY_READ')")
    public Page<TemplateCategoryResponse> getPage(@RequestParam(required = false) String search,
            @RequestParam(required = false) String source, Pageable pageable) {
        if (pageable.getPageSize() > 100) {
            throw new ProjectTemplateException(422, "Page size must be between 1 and 100", Map.of());
        }
        return service.getPage(search, source, pageable);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PROJECT_TEMPLATE_CATEGORY_CREATE')")
    public TemplateCategoryResponse create(@RequestBody TemplateCategoryRequest request) {
        return service.create(request);
    }

    // Query parameters preserve category names containing slashes and other reserved URL characters.
    @PutMapping
    @PreAuthorize("hasAuthority('PROJECT_TEMPLATE_CATEGORY_UPDATE')")
    public TemplateCategoryResponse update(@RequestParam String name, @RequestBody TemplateCategoryRequest request) {
        return service.update(name, request);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PROJECT_TEMPLATE_CATEGORY_DELETE')")
    public void delete(@RequestParam String name) {
        service.delete(name);
    }
}
