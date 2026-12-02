package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.mapper.BaseMapperConfig;
import com.example.starter_project_2025.base.crud.mapper.IgnoreAuditFields;
import org.mapstruct.Mapping;
import org.mapstruct.Mapper;
import org.mapstruct.AfterMapping;
import org.mapstruct.MappingTarget;

@Mapper(componentModel = "spring", config = BaseMapperConfig.class)
public interface DepartmentMapper
        extends BaseCrudMapper<Department, DepartmentDTO> {

    @Override
    @IgnoreAuditFields
    @Mapping(target = "parent", ignore = true)
    Department toEntity(DepartmentDTO dto);

    @Override
    @Mapping(target = "parentDepartmentId", source = "parent.id")
    @Mapping(target = "parentDepartmentName", source = "parent.name")
    @Mapping(target = "locationName", ignore = true)
    DepartmentDTO toResponse(Department entity);

    @AfterMapping
    default void fillStatusFromActiveFlag(Department entity, @MappingTarget DepartmentDTO response) {
        if (response.getStatus() == null) {
            response.setStatus(Boolean.FALSE.equals(entity.getIsActive())
                    ? DepartmentStatus.INACTIVE : DepartmentStatus.ACTIVE);
        }
    }
}
