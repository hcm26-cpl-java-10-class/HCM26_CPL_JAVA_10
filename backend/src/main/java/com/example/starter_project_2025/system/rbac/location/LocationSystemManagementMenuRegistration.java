package com.example.starter_project_2025.system.rbac.location;

import com.example.starter_project_2025.init.annotation.ResourceMenu;

/** Registers a second menu entry while preserving the existing RBAC menu. */
@ResourceMenu(
        title = "Location",
        group = "System Management",
        icon = "location",
        url = "/system-management/locations",
        order = 3,
        permission = "LOCATION_READ"
)
public class LocationSystemManagementMenuRegistration {
}
