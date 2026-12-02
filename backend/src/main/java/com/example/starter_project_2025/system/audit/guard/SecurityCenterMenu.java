package com.example.starter_project_2025.system.audit.guard;

import com.example.starter_project_2025.init.annotation.ResourceMenu;

@ResourceMenu(
        title = "Security",
        group = "RBAC Management",
        icon = "shield-alert",
        url = "/admin/security",
        order = 5,
        permission = "USER_READ"
)
public class SecurityCenterMenu {
}
