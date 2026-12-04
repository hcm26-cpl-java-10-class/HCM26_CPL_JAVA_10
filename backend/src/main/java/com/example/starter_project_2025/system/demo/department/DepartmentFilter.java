package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.dto.BaseFilter;

public class DepartmentFilter extends BaseFilter {

    private Long locationId;

    private Boolean unassignedLocation;

    private String nameInitial;

    public Long getLocationId() {
        return locationId;
    }

    public void setLocationId(Long locationId) {
        this.locationId = locationId;
    }

    public Boolean getUnassignedLocation() {
        return unassignedLocation;
    }

    public void setUnassignedLocation(Boolean unassignedLocation) {
        this.unassignedLocation = unassignedLocation;
    }

    public String getNameInitial() {
        return nameInitial;
    }

    public void setNameInitial(String nameInitial) {
        this.nameInitial = nameInitial;
    }
}