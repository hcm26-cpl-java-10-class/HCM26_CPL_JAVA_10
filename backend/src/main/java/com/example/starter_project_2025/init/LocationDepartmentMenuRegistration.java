package com.example.starter_project_2025.init;

import com.example.starter_project_2025.init.annotation.ResourceMenu;

@ResourceMenu(
        title = "Location & Department",
        group = "System Management",
        icon = "departments",
        url = "/fams/location-department",
        order = 2,
        permission = "USER_READ"
)
public class LocationDepartmentMenuRegistration {
}
