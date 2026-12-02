
package com.example.starter_project_2025.system.management.student;

import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.mapper.BaseMapperConfig;
import com.example.starter_project_2025.base.crud.mapper.IgnoreAuditFields;
import com.example.starter_project_2025.system.training.ClassEnrollment;
import com.example.starter_project_2025.system.training.ClassEnrollmentRepository;

import org.mapstruct.*;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.List;
import java.util.stream.Collectors;

@Mapper(componentModel = "spring", config = BaseMapperConfig.class)
public abstract class StudentMapper
        implements BaseCrudMapper<Student, StudentDTO> {

    @Autowired
    protected ClassEnrollmentRepository classEnrollmentRepository;

    @Override
    @IgnoreAuditFields
    @Mapping(target = "passwordHash", ignore = true)
    @Mapping(target = "password", ignore = true)
    @Mapping(target = "locked", ignore = true)
    @Mapping(target = "departments", ignore = true)
    public abstract Student toEntity(StudentDTO dto);

    @Override
    @Mapping(target = "accountStatus", expression = "java(mapAccountStatus(entity))")
    @Mapping(target = "trainingClassIds", ignore = true)
    @Mapping(target = "trainingClass", ignore = true)
    @Mapping(target = "departmentNames", ignore = true)
    public abstract StudentDTO toResponse(Student entity);

    @AfterMapping
    protected void mapTrainingClasses(
            Student entity,
            @MappingTarget StudentDTO dto
    ) {
        if (entity == null || entity.getId() == null) {
            return;
        }

        List<ClassEnrollment> enrollments = classEnrollmentRepository
                .findByTraineeIdAndIsActiveTrue(entity.getId())
                .stream()
                .filter(enrollment -> enrollment.getStatus() == ClassEnrollment.Status.ACTIVE)
                .toList();

        dto.setTrainingClassIds(
                enrollments.stream()
                        .map(e -> e.getTrainingClass().getId())
                        .distinct()
                        .toList()
        );

        dto.setTrainingClass(
                enrollments.stream()
                        .map(e -> e.getTrainingClass().getCode())
                        .filter(code -> code != null && !code.isBlank())
                        .distinct()
                        .sorted()
                        .collect(Collectors.joining(", "))
        );
    }

    @AfterMapping
    protected void mapDepartments(
            Student entity,
            @MappingTarget StudentDTO dto
    ) {
        if (entity == null || entity.getDepartments() == null) {
            return;
        }

        dto.setDepartmentNames(
                entity.getDepartments().stream()
                        .map(department ->
                                department.getName() == null
                                        || department.getName().isBlank()
                                        ? department.getCode()
                                        : department.getName()
                        )
                        .filter(name -> name != null && !name.isBlank())
                        .distinct()
                        .sorted()
                        .toList()
        );
    }

    protected String mapAccountStatus(Student student) {

        if (Boolean.FALSE.equals(student.getIsActive())) {
            return "INACTIVE";
        }

        if (Boolean.TRUE.equals(student.getLocked())) {
            return "LOCKED";
        }

        return "ACTIVE";
    }

    @Override
    @IgnoreAuditFields
    @Mapping(target = "passwordHash", ignore = true)
    @Mapping(target = "password", ignore = true)
    @Mapping(target = "locked", ignore = true)
    @Mapping(target = "departments", ignore = true)
    @BeanMapping(
            nullValuePropertyMappingStrategy =
                    NullValuePropertyMappingStrategy.IGNORE
    )
    public abstract void update(
            @MappingTarget Student entity,
            StudentDTO dto
    );
}
