package com.example.starter_project_2025.system.project.template;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.example.starter_project_2025.system.menu.module.ModuleRepository;
import com.example.starter_project_2025.system.project.template.config.ProjectTemplateAccessInitializer;
import com.example.starter_project_2025.system.rbac.permission.Permission;
import com.example.starter_project_2025.system.rbac.permission.PermissionRepository;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class TemplateCategoryAccessInitializerTest {
    @Test
    void registersCategoryPermissionsIdempotentlyForManagersWithoutGrantingTeachersOrStudents() {
        var permissions = mock(PermissionRepository.class);
        var roles = mock(RoleRepository.class);
        var modules = mock(ModuleRepository.class);
        Map<String, Permission> saved = new HashMap<>();
        when(permissions.findByName(any())).thenAnswer(call -> Optional.ofNullable(saved.get(call.getArgument(0))));
        when(permissions.save(any())).thenAnswer(call -> {
            Permission permission = call.getArgument(0);
            saved.put(permission.getName(), permission);
            return permission;
        });
        var admin = Role.builder().name("ADMIN").permissions(new HashSet<>()).build();
        var manager = Role.builder().name("PROGRAM_MANAGER").permissions(new HashSet<>()).build();
        var teacher = Role.builder().name("TEACHER").permissions(new HashSet<>()).build();
        var student = Role.builder().name("STUDENT").permissions(new HashSet<>()).build();
        var allRoles = Map.of("ADMIN", admin, "PROGRAM_MANAGER", manager, "TEACHER", teacher, "STUDENT", student);
        when(roles.findByName(any())).thenAnswer(call -> Optional.ofNullable(allRoles.get(call.getArgument(0))));
        var initializer = new ProjectTemplateAccessInitializer(permissions, roles, modules);
        initializer.run();
        initializer.run();
        for (Role role : allRoles.values()) {
            var categoryPermissions = role.getPermissions().stream()
                    .filter(permission -> "PROJECT_TEMPLATE_CATEGORY".equals(permission.getResource())).toList();
            if (role == admin || role == manager) {
                assertThat(categoryPermissions).extracting(Permission::getAction)
                        .containsExactlyInAnyOrder("READ", "CREATE", "UPDATE", "DELETE");
            } else assertThat(categoryPermissions).isEmpty();
        }
    }
}
