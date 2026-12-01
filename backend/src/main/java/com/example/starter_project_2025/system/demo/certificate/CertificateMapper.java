package com.example.starter_project_2025.system.demo.certificate;

import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.mapper.BaseMapperConfig;
import com.example.starter_project_2025.base.crud.mapper.IgnoreAuditFields;
import com.example.starter_project_2025.system.demo.category.Category;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.List;

@Mapper(componentModel = "spring", config = BaseMapperConfig.class)
public interface CertificateMapper extends BaseCrudMapper<Certificate, CertificateDTO> {
    @Override
    @IgnoreAuditFields
    @Mapping(target = "course", ignore = true)
    @Mapping(target = "user", ignore = true)
    @Mapping(target = "status", ignore = true)
    @Mapping(target = "revokedAt", ignore = true)
    @Mapping(target = "revokedReason", ignore = true)
    @Mapping(target = "revokedBy", ignore = true)
    Certificate toEntity(CertificateDTO dto);

    @Mapping(source = "course.id", target = "courseId")
    @Mapping(source = "course.name", target = "courseName")
    @Mapping(target = "instructorName", expression = "java(resolveInstructorName(entity))")
    @Mapping(target = "skills", expression = "java(resolveSkills(entity))")
    @Mapping(source = "user.id", target = "userId")
    @Mapping(source = "user.email", target = "userEmail")
    @Mapping(
            target = "userFullName",
            expression = "java(entity.getUser() != null ? entity.getUser().getFullName() : null)"
    )
    @Mapping(target = "credentialCode", expression = "java(entity.credentialCode())")
    @Mapping(target = "status", expression = "java(entity.effectiveStatus())")
    CertificateDTO toResponse(Certificate entity);

    default String resolveInstructorName(Certificate entity) {
        if (entity == null || entity.getCourse() == null) {
            return null;
        }
        if (entity.getCourse().getInstructor() != null && !entity.getCourse().getInstructor().isBlank()) {
            return entity.getCourse().getInstructor().trim();
        }
        return null;
    }

    default List<String> resolveSkills(Certificate entity) {
        if (entity == null || entity.getCourse() == null || entity.getCourse().getCategories() == null) {
            return List.of();
        }
        try {
            return entity.getCourse().getCategories().stream()
                    .filter(c -> c != null && c.getName() != null && !c.getName().isBlank())
                    .map(Category::getName)
                    .sorted()
                    .toList();
        } catch (Exception ex) {
            return List.of();
        }
    }
}
