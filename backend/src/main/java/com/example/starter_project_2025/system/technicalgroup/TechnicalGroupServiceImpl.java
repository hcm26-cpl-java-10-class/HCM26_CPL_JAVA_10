package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.service.BaseCrudServiceImpl;
import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.subject.Subject;
import com.example.starter_project_2025.system.subject.SubjectRepository;
import com.example.starter_project_2025.system.trainingprogram.TrainingProgram;
import com.example.starter_project_2025.system.trainingprogram.TrainingProgramRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

@Service
@Transactional
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class TechnicalGroupServiceImpl
        extends BaseCrudServiceImpl<TechnicalGroup, Long, TechnicalGroupDTO, TechnicalGroupFilter>
        implements TechnicalGroupService {

    static final Pattern CODE_PATTERN = Pattern.compile("^[A-Za-z0-9_-]+$");
    static final Pattern NUMERIC_ONLY = Pattern.compile("^[0-9]+(\\.[0-9]+)?$");

    TechnicalGroupMapper technicalGroupMapper;
    TechnicalGroupRepository technicalGroupRepository;
    SubjectRepository subjectRepository;
    TrainingProgramRepository trainingProgramRepository;

    @Override
    protected BaseCrudRepository<TechnicalGroup, Long> getRepository() {
        return technicalGroupRepository;
    }

    @Override
    protected BaseCrudMapper<TechnicalGroup, TechnicalGroupDTO> getMapper() {
        return technicalGroupMapper;
    }

    @Override
    protected String[] searchableFields() {
        return new String[]{"code", "name", "description"};
    }

    @Override
    protected void beforeCreate(TechnicalGroup entity, TechnicalGroupDTO request, ValidationContext ctx) {
        normalizeRequest(request);
        if (request.getIsActive() == null) {
            request.setIsActive(true);
        }
        if (request.getDisplayOrder() == null) {
            request.setDisplayOrder(0);
        }

        entity.setCode(request.getCode());
        entity.setName(request.getName());
        entity.setDescription(request.getDescription());
        entity.setDisplayOrder(request.getDisplayOrder());
        entity.setIsActive(request.getIsActive());

        validateFields(request.getCode(), request.getName(), null, ctx);
    }

    @Override
    protected void beforeUpdate(TechnicalGroup entity, TechnicalGroupDTO request, ValidationContext ctx) {
        normalizeRequest(request);
        String resolvedCode = request.getCode() != null ? request.getCode() : entity.getCode();
        String resolvedName = request.getName() != null ? request.getName() : entity.getName();
        request.setCode(resolvedCode);
        request.setName(resolvedName);
        if (request.getDisplayOrder() == null && entity.getDisplayOrder() == null) {
            request.setDisplayOrder(0);
        }

        validateFields(resolvedCode, resolvedName, entity.getId(), ctx);
    }

    @Override
    public TechnicalGroupDTO create(TechnicalGroupDTO request) {
        TechnicalGroupDTO created = super.create(request);
        created.setTopicCount(0L);
        created.setProgramCount(0L);
        return created;
    }

    @Override
    public TechnicalGroupDTO update(Long id, TechnicalGroupDTO request) {
        TechnicalGroup existing = technicalGroupRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Technical group not found with ID: " + id));
        String previousName = existing.getName();
        String previousCode = existing.getCode();

        TechnicalGroupDTO updated = super.update(id, request);
        if (previousName != null && updated.getName() != null && !previousName.equals(updated.getName())) {
            syncRenamedTechnicalGroup(previousName, updated.getName());
        }
        if (previousCode != null && updated.getCode() != null
                && !previousCode.equalsIgnoreCase(updated.getCode())
                && !previousCode.equalsIgnoreCase(previousName)
                && updated.getName() != null) {
            syncRenamedTechnicalGroup(previousCode, updated.getName());
        }
        attachUsageCounts(List.of(updated));
        return updated;
    }

    @Override
    @Transactional(readOnly = true)
    public TechnicalGroupDTO getById(Long id) {
        TechnicalGroupDTO dto = super.getById(id);
        attachUsageCounts(List.of(dto));
        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public Page<TechnicalGroupDTO> getAll(Pageable pageable, String search, TechnicalGroupFilter filter) {
        Page<TechnicalGroupDTO> page = super.getAll(pageable, search, filter);
        attachUsageCounts(page.getContent());
        return page;
    }

    @Override
    @Transactional(readOnly = true)
    public List<TechnicalGroupDTO> getActiveGroups() {
        List<TechnicalGroupDTO> active = technicalGroupRepository.findByIsActiveTrueOrderByDisplayOrderAscNameAsc()
                .stream()
                .map(technicalGroupMapper::toResponse)
                .toList();
        attachUsageCounts(active);
        return active;
    }

    @Override
    public TechnicalGroupDTO changeStatus(Long id, Boolean isActive) {
        TechnicalGroup entity = technicalGroupRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Technical group not found with ID: " + id));
        entity.setIsActive(Boolean.TRUE.equals(isActive));
        TechnicalGroup saved = technicalGroupRepository.save(entity);
        TechnicalGroupDTO dto = technicalGroupMapper.toResponse(saved);
        attachUsageCounts(List.of(dto));
        return dto;
    }

    @Override
    @Transactional(readOnly = true)
    public boolean isReferenced(Long id) {
        if (id == null) {
            return false;
        }
        return technicalGroupRepository.findById(id)
                .map(this::isEntityReferenced)
                .orElse(false);
    }

    @Override
    protected void beforeDelete(TechnicalGroup entity) {
        if (isEntityReferenced(entity)) {
            throw new BadRequestException(String.format(
                    "Cannot delete technical group [%s - %s] because it is referenced by topics or training programs. "
                            + "Please deactivate it instead.",
                    entity.getCode(), entity.getName()
            ));
        }
    }

    private boolean isEntityReferenced(TechnicalGroup entity) {
        String name = entity.getName();
        String code = entity.getCode();
        boolean usedInSubjects = (name != null && subjectRepository.existsByTechnicalGroupIgnoreCase(name))
                || (code != null && subjectRepository.existsByTechnicalGroupIgnoreCase(code));
        if (usedInSubjects) {
            return true;
        }
        return (name != null && trainingProgramRepository.existsByTechnicalGroupIgnoreCase(name))
                || (code != null && trainingProgramRepository.existsByTechnicalGroupIgnoreCase(code));
    }

    private void syncRenamedTechnicalGroup(String previousName, String newName) {
        List<Subject> subjects = subjectRepository.findByTechnicalGroupIgnoreCase(previousName);
        if (subjects != null && !subjects.isEmpty()) {
            subjects.forEach(s -> s.setTechnicalGroup(newName));
            subjectRepository.saveAll(subjects);
        }
        List<TrainingProgram> programs = trainingProgramRepository.findByTechnicalGroupIgnoreCase(previousName);
        if (programs != null && !programs.isEmpty()) {
            programs.forEach(p -> p.setTechnicalGroup(newName));
            trainingProgramRepository.saveAll(programs);
        }
    }

    private void attachUsageCounts(List<TechnicalGroupDTO> dtos) {
        if (dtos == null || dtos.isEmpty()) {
            return;
        }
        Map<String, Long> topicCounts = toCountMap(subjectRepository.countGroupedByTechnicalGroup());
        Map<String, Long> programCounts = toCountMap(trainingProgramRepository.countGroupedByTechnicalGroup());

        for (TechnicalGroupDTO dto : dtos) {
            if (dto == null) {
                continue;
            }
            dto.setTopicCount(sumDistinctKeyCounts(topicCounts, dto.getName(), dto.getCode()));
            dto.setProgramCount(sumDistinctKeyCounts(programCounts, dto.getName(), dto.getCode()));
        }
    }

    private static Map<String, Long> toCountMap(List<Object[]> rows) {
        if (rows == null || rows.isEmpty()) {
            return Collections.emptyMap();
        }
        Map<String, Long> map = new HashMap<>();
        for (Object[] row : rows) {
            if (row == null || row.length < 2 || row[0] == null || row[1] == null) {
                continue;
            }
            String key = String.valueOf(row[0]).trim().toLowerCase(Locale.ROOT);
            long count = ((Number) row[1]).longValue();
            map.merge(key, count, Long::sum);
        }
        return map;
    }

    private static long sumDistinctKeyCounts(Map<String, Long> counts, String name, String code) {
        String nameKey = name == null ? "" : name.trim().toLowerCase(Locale.ROOT);
        String codeKey = code == null ? "" : code.trim().toLowerCase(Locale.ROOT);
        long total = nameKey.isEmpty() ? 0L : counts.getOrDefault(nameKey, 0L);
        if (!codeKey.isEmpty() && !Objects.equals(codeKey, nameKey)) {
            total += counts.getOrDefault(codeKey, 0L);
        }
        return total;
    }

    private void normalizeRequest(TechnicalGroupDTO request) {
        if (request == null) {
            return;
        }
        if (request.getCode() != null) {
            String trimmed = request.getCode().trim().toUpperCase(Locale.ROOT);
            request.setCode(trimmed.isEmpty() ? null : trimmed);
        }
        if (request.getName() != null) {
            String trimmed = request.getName().trim();
            request.setName(trimmed.isEmpty() ? null : trimmed);
        }
        if (request.getDescription() != null) {
            String trimmed = request.getDescription().trim();
            request.setDescription(trimmed.isEmpty() ? null : trimmed);
        }
    }

    private void validateFields(String code, String name, Long excludedId, ValidationContext ctx) {
        if (code == null || code.isBlank()) {
            ctx.add("code", "Technical group code is required");
        } else if (!CODE_PATTERN.matcher(code).matches()) {
            ctx.add("code", "Code may only contain letters, digits, '_' and '-'");
        } else {
            boolean duplicateCode = excludedId == null
                    ? technicalGroupRepository.existsByCodeIgnoreCase(code)
                    : technicalGroupRepository.existsByCodeIgnoreCaseAndIdNot(code, excludedId);
            if (duplicateCode) {
                ctx.add("code", "Technical group code '" + code + "' already exists");
            }
        }

        if (name == null || name.isBlank()) {
            ctx.add("name", "Technical group name is required");
        } else if (NUMERIC_ONLY.matcher(name).matches()) {
            ctx.add("name", "Technical Group name must be text (cannot be only numbers)");
        } else {
            boolean duplicateName = excludedId == null
                    ? technicalGroupRepository.existsByNameIgnoreCase(name)
                    : technicalGroupRepository.existsByNameIgnoreCaseAndIdNot(name, excludedId);
            if (duplicateName) {
                ctx.add("name", "Technical group name '" + name + "' already exists");
            }
        }
    }
}
