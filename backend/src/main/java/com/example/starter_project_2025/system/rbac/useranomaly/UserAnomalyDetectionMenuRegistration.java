package com.example.starter_project_2025.system.rbac.useranomaly;

import com.example.starter_project_2025.init.annotation.ResourceMenu;

@ResourceMenu(
        title = "AI Abnormal User Detection",
        group = "RBAC Management",
        icon = "shield-alert",
        url = "/ai-abnormal-user-detection",
        order = 6,
        permission = "USER_READ"
)
public class UserAnomalyDetectionMenuRegistration {
}
