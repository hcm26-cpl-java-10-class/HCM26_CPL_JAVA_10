package com.example.starter_project_2025.system.project.template.config;

import com.example.starter_project_2025.config.startup.StartupMutation;

import com.example.starter_project_2025.system.rbac.permission.Permission;
import com.example.starter_project_2025.system.rbac.permission.PermissionRepository;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Order(4)
@RequiredArgsConstructor
@StartupMutation
public class ProjectTemplateAccessInitializer implements CommandLineRunner {
    private final PermissionRepository permissions;
    private final RoleRepository roles;
    private final com.example.starter_project_2025.system.menu.module.ModuleRepository modules;

    @Override
    @Transactional
    public void run(String... args) {
        modules.findByUrl("/project-template-versions").ifPresent(module -> {
            module.setIsActive(false);
            modules.save(module);
        });
        var templatePermissions = new ArrayList<Permission>();
        for (String action : List.of("READ", "CREATE", "UPDATE", "ACTIVATE", "ARCHIVE")) {
            templatePermissions.add(permission(action));
        }

        Permission reviewPermission = permission("REVIEW");

        roles.findByName("ADMIN").ifPresent(role -> {
            role.getPermissions().add(reviewPermission);
            roles.save(role);
        });

        roles.findByName("MENTOR").ifPresent(role -> {
            role.getPermissions().add(reviewPermission);
            roles.save(role);
        });

        for (String name : List.of("ADMIN", "PROGRAM_MANAGER")) {
            roles.findByName(name).ifPresent(role -> {
                role.getPermissions().addAll(templatePermissions);
                for (String action : List.of("READ", "CREATE", "UPDATE", "DELETE")) {
                    role.getPermissions().add(categoryPermission(action));
                }
                roles.save(role);
            });
        }
        for (String name : List.of("MENTOR", "TEACHER", "TRAINER")) {
            roles.findByName(name).ifPresent(role -> {
                templatePermissions.stream().filter(permission -> !"ACTIVATE".equals(permission.getAction()))
                        .forEach(role.getPermissions()::add);
                roles.save(role);
            });
        }
        roles.findByName("PROGRAM_MANAGER").ifPresent(role -> {
            permissions.findByName("MENU_READ").ifPresent(permission -> role.getPermissions().add(permission));
            roles.save(role);
        });
    }

    private Permission permission(String action) {
        String name = "PROJECT_TEMPLATE_" + action;
        Permission permission = permissions.findByName(name).orElseGet(() ->
                Permission.builder().name(name).resource("PROJECT_TEMPLATE").action(action).build());
        permission.setIsActive(true);
        return permissions.save(permission);
    }

    private Permission categoryPermission(String action) {
        String name = "PROJECT_TEMPLATE_CATEGORY_" + action;
        Permission permission = permissions.findByName(name).orElseGet(() ->
                Permission.builder().name(name).resource("PROJECT_TEMPLATE_CATEGORY").action(action).build());
        permission.setIsActive(true);
        return permissions.save(permission);
    }
}
