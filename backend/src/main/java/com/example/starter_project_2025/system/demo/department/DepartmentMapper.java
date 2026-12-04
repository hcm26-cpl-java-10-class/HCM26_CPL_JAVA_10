package com.example.starter_project_2025.system.demo.department;

import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.mapper.BaseMapperConfig;
import com.example.starter_project_2025.base.crud.mapper.IgnoreAuditFields;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

@Mapper(componentModel = "spring", config = BaseMapperConfig.class)
public interface DepartmentMapper
        extends BaseCrudMapper<Department, DepartmentDTO> {

    @Override
    @IgnoreAuditFields
    @Mapping(target = "location", ignore = true)
    @Mapping(target = "tenant", ignore = true)
    @Mapping(target = "version", ignore = true)
    Department toEntity(DepartmentDTO dto);

    @Override
    @Mapping(target = "locationId", source = "location.id")
    @Mapping(target = "locationName", source = "location.name")
    @Mapping(target = "locationPath", source = "location.path")
    @Mapping(target = "tenantId", source = "tenant.id")
    @Mapping(target = "tenantName", source = "tenant.name")
    DepartmentDTO toResponse(Department entity);

}
