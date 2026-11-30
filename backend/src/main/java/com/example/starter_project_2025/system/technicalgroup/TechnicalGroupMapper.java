package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.mapper.BaseMapperConfig;
import com.example.starter_project_2025.base.crud.mapper.IgnoreAuditFields;
import org.mapstruct.BeanMapping;
import org.mapstruct.Mapper;
import org.mapstruct.MappingTarget;
import org.mapstruct.NullValuePropertyMappingStrategy;

@Mapper(componentModel = "spring", config = BaseMapperConfig.class)
public interface TechnicalGroupMapper extends BaseCrudMapper<TechnicalGroup, TechnicalGroupDTO> {

    @Override
    @IgnoreAuditFields
    TechnicalGroup toEntity(TechnicalGroupDTO dto);

    @Override
    @BeanMapping(nullValuePropertyMappingStrategy = NullValuePropertyMappingStrategy.IGNORE)
    @IgnoreAuditFields
    void update(@MappingTarget TechnicalGroup entity, TechnicalGroupDTO dto);
}
