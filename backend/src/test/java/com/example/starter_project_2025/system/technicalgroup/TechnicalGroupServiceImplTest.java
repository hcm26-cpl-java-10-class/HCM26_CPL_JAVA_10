package com.example.starter_project_2025.system.technicalgroup;

import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.subject.Subject;
import com.example.starter_project_2025.system.subject.SubjectRepository;
import com.example.starter_project_2025.system.trainingprogram.TrainingProgram;
import com.example.starter_project_2025.system.trainingprogram.TrainingProgramRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TechnicalGroupServiceImplTest {

    @Mock
    private TechnicalGroupMapper technicalGroupMapper;

    @Mock
    private TechnicalGroupRepository technicalGroupRepository;

    @Mock
    private SubjectRepository subjectRepository;

    @Mock
    private TrainingProgramRepository trainingProgramRepository;

    @InjectMocks
    private TechnicalGroupServiceImpl technicalGroupService;

    private TechnicalGroup existingEntity;

    @BeforeEach
    void setUp() {
        var auth = new UsernamePasswordAuthenticationToken(
                "admin",
                null,
                List.of(
                        new SimpleGrantedAuthority("TECHNICAL_GROUP_READ"),
                        new SimpleGrantedAuthority("TECHNICAL_GROUP_CREATE"),
                        new SimpleGrantedAuthority("TECHNICAL_GROUP_UPDATE"),
                        new SimpleGrantedAuthority("TECHNICAL_GROUP_DELETE")
                )
        );
        SecurityContextHolder.getContext().setAuthentication(auth);

        existingEntity = TechnicalGroup.builder()
                .id(1L)
                .code("JAVA")
                .name("Java")
                .description("Java backend track")
                .displayOrder(1)
                .isActive(true)
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("beforeCreate - normalizes code uppercase, trims name/description, defaults active & order")
    void beforeCreate_NormalizesAndDefaults() {
        TechnicalGroup entity = new TechnicalGroup();
        TechnicalGroupDTO dto = TechnicalGroupDTO.builder()
                .code("  spring_boot  ")
                .name("  Spring Boot  ")
                .description("   ")
                .build();
        ValidationContext ctx = new ValidationContext();

        when(technicalGroupRepository.existsByCodeIgnoreCase("SPRING_BOOT")).thenReturn(false);
        when(technicalGroupRepository.existsByNameIgnoreCase("Spring Boot")).thenReturn(false);

        technicalGroupService.beforeCreate(entity, dto, ctx);

        assertFalse(ctx.hasErrors());
        assertEquals("SPRING_BOOT", entity.getCode());
        assertEquals("Spring Boot", entity.getName());
        assertEquals(null, entity.getDescription());
        assertEquals(0, entity.getDisplayOrder());
        assertEquals(true, entity.getIsActive());
    }

    @Test
    @DisplayName("beforeCreate - rejects duplicate code, duplicate name, and numeric-only name")
    void beforeCreate_InvalidFields_AddsValidationErrors() {
        TechnicalGroupDTO duplicateDto = TechnicalGroupDTO.builder()
                .code("JAVA")
                .name("Java")
                .build();
        ValidationContext dupCtx = new ValidationContext();
        when(technicalGroupRepository.existsByCodeIgnoreCase("JAVA")).thenReturn(true);
        when(technicalGroupRepository.existsByNameIgnoreCase("Java")).thenReturn(true);

        technicalGroupService.beforeCreate(new TechnicalGroup(), duplicateDto, dupCtx);
        assertTrue(dupCtx.hasErrors());
        assertTrue(dupCtx.getErrors().containsKey("code"));
        assertTrue(dupCtx.getErrors().containsKey("name"));

        TechnicalGroupDTO numericNameDto = TechnicalGroupDTO.builder()
                .code("CODE1")
                .name("12345")
                .build();
        ValidationContext numCtx = new ValidationContext();
        when(technicalGroupRepository.existsByCodeIgnoreCase("CODE1")).thenReturn(false);

        technicalGroupService.beforeCreate(new TechnicalGroup(), numericNameDto, numCtx);
        assertTrue(numCtx.hasErrors());
        assertTrue(numCtx.getErrors().containsKey("name"));
    }

    @Test
    @DisplayName("update - propagates renamed group name to referencing subjects and training programs")
    void update_RenamedGroup_SyncsSubjectsAndPrograms() {
        TechnicalGroupDTO request = TechnicalGroupDTO.builder()
                .code("JAVA")
                .name("Java Enterprise")
                .description("Updated")
                .displayOrder(1)
                .build();
        request.setIsActive(true);

        TechnicalGroup saved = TechnicalGroup.builder()
                .id(1L)
                .code("JAVA")
                .name("Java Enterprise")
                .description("Updated")
                .displayOrder(1)
                .isActive(true)
                .build();

        TechnicalGroupDTO responseDto = TechnicalGroupDTO.builder()
                .code("JAVA")
                .name("Java Enterprise")
                .build();
        responseDto.setId(1L);

        Subject topic = Subject.builder().id(10L).code("JAVA_CORE").technicalGroup("Java").build();
        TrainingProgram program = TrainingProgram.builder().id(20L).code("BE_JAVA").technicalGroup("Java").build();

        when(technicalGroupRepository.findById(1L)).thenReturn(Optional.of(existingEntity));
        when(technicalGroupRepository.existsByCodeIgnoreCaseAndIdNot("JAVA", 1L)).thenReturn(false);
        when(technicalGroupRepository.existsByNameIgnoreCaseAndIdNot("Java Enterprise", 1L)).thenReturn(false);
        when(technicalGroupRepository.save(any(TechnicalGroup.class))).thenReturn(saved);
        when(technicalGroupMapper.toResponse(saved)).thenReturn(responseDto);
        when(subjectRepository.findByTechnicalGroupIgnoreCase("Java")).thenReturn(List.of(topic));
        when(trainingProgramRepository.findByTechnicalGroupIgnoreCase("Java")).thenReturn(List.of(program));
        when(subjectRepository.countGroupedByTechnicalGroup()).thenReturn(Collections.emptyList());
        when(trainingProgramRepository.countGroupedByTechnicalGroup()).thenReturn(Collections.emptyList());

        TechnicalGroupDTO result = technicalGroupService.update(1L, request);

        assertEquals("Java Enterprise", topic.getTechnicalGroup());
        assertEquals("Java Enterprise", program.getTechnicalGroup());
        assertEquals(0L, result.getTopicCount());
        assertEquals(0L, result.getProgramCount());
        verify(subjectRepository).saveAll(List.of(topic));
        verify(trainingProgramRepository).saveAll(List.of(program));
    }

    @Test
    @DisplayName("beforeDelete - throws BadRequestException when referenced by subjects or programs")
    void beforeDelete_Referenced_ThrowsBadRequest() {
        when(subjectRepository.existsByTechnicalGroupIgnoreCase("Java")).thenReturn(true);

        BadRequestException ex = assertThrows(
                BadRequestException.class,
                () -> technicalGroupService.beforeDelete(existingEntity)
        );
        assertTrue(ex.getMessage().contains("Cannot delete technical group"));
    }

    @Test
    @DisplayName("isReferenced - returns true when used in training programs by code or name")
    void isReferenced_UsedInPrograms_ReturnsTrue() {
        when(technicalGroupRepository.findById(1L)).thenReturn(Optional.of(existingEntity));
        when(subjectRepository.existsByTechnicalGroupIgnoreCase(any())).thenReturn(false);
        when(trainingProgramRepository.existsByTechnicalGroupIgnoreCase("Java")).thenReturn(false);
        when(trainingProgramRepository.existsByTechnicalGroupIgnoreCase("JAVA")).thenReturn(true);

        assertTrue(technicalGroupService.isReferenced(1L));
    }

    @Test
    @DisplayName("getActiveGroups - attaches distinct topicCount and programCount across code & name keys")
    void getActiveGroups_AttachesUsageCounts() {
        TechnicalGroupDTO dto = TechnicalGroupDTO.builder().code("JAVA").name("Java").displayOrder(1).build();
        dto.setId(1L);

        when(technicalGroupRepository.findByIsActiveTrueOrderByDisplayOrderAscNameAsc())
                .thenReturn(List.of(existingEntity));
        when(technicalGroupMapper.toResponse(existingEntity)).thenReturn(dto);
        when(subjectRepository.countGroupedByTechnicalGroup())
                .thenReturn(Collections.singletonList(new Object[]{"Java", 3L}));
        when(trainingProgramRepository.countGroupedByTechnicalGroup())
                .thenReturn(List.of(new Object[]{"JAVA", 1L}, new Object[]{"Java", 1L}));

        List<TechnicalGroupDTO> result = technicalGroupService.getActiveGroups();

        assertEquals(1, result.size());
        assertEquals(3L, result.get(0).getTopicCount());
        assertEquals(2L, result.get(0).getProgramCount());
    }
}
