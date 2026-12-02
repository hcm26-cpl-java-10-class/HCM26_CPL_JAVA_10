package com.example.starter_project_2025.system.demo.department;

import java.util.List;

public record DepartmentLocationMoveRequest(List<Long> departmentIds, Long targetLocationId) {}
