package com.example.starter_project_2025.system.rbac.userreport;

import com.example.starter_project_2025.init.annotation.ResourceMenu;

@ResourceMenu(
        title = "User Management Report",
        group = "RBAC Management",
        icon = "bar-chart",
        url = "/user-management-report",
        order = 5,
        permission = "USER_READ"
)
public class UserManagementReportMenuRegistration {
}
