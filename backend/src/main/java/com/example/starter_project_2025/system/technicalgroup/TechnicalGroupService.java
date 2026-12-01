package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.crud.service.BaseCrudService;

import java.util.List;

public interface TechnicalGroupService extends BaseCrudService<Long, TechnicalGroupDTO, TechnicalGroupFilter> {

    List<TechnicalGroupDTO> getActiveGroups();

    TechnicalGroupDTO changeStatus(Long id, Boolean isActive);

    boolean isReferenced(Long id);
}
