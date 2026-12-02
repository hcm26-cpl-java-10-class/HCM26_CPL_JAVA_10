package com.example.starter_project_2025.system.rbac.user;

import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.demo.department.DepartmentRepository;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class UserImportCatalog {

    private final RoleRepository roleRepository;
    private final DepartmentRepository departmentRepository;

    public record EntityCatalog(Map<String, Role> rolesByName,
                                Map<String, Department> departmentsByCode) {
    }

    public EntityCatalog loadEntityCatalog() {
        Map<String, Role> rolesByName = new HashMap<>();
        for (Role role : roleRepository.findAll()) {
            rolesByName.putIfAbsent(role.getName().toLowerCase(Locale.ROOT), role);
        }

        Map<String, Department> departmentsByCode = new HashMap<>();
        for (Department department : departmentRepository.findAll()) {
            departmentsByCode.putIfAbsent(department.getCode().toLowerCase(Locale.ROOT), department);
        }
        return new EntityCatalog(Map.copyOf(rolesByName), Map.copyOf(departmentsByCode));
    }
}
