package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.init.annotation.ResourceMenu;

/** Registers a second menu entry while preserving the existing RBAC menu. */
@ResourceMenu(
        title = "Department",
        group = "System Management",
        icon = "building",
        url = "/system-management/departments",
        order = 4,
        permission = "DEPARTMENT_READ"
)
public class DepartmentSystemManagementMenuRegistration {
}
