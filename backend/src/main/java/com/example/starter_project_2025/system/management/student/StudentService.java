package com.example.starter_project_2025.system.management.student;

import com.example.starter_project_2025.base.crud.service.BaseCrudService;

public interface StudentService extends BaseCrudService<Long, StudentDTO, StudentFilter> {
    void syncTrainingClassesFromImport(Student student);
}
