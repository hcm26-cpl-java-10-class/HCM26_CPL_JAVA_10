package com.example.starter_project_2025.system.subject;

import com.example.starter_project_2025.system.demo.session.SessionRepository;
import com.example.starter_project_2025.system.trainingprogram.ProgramSubject;
import com.example.starter_project_2025.system.trainingprogram.ProgramSubjectRepository;
import com.example.starter_project_2025.system.trainingprogram.TeachingAssignmentRepository;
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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SubjectServiceSessionCountTest {

    @Mock
    private SubjectMapper subjectMapper;

    @Mock
    private SubjectRepository subjectRepository;

    @Mock
    private SubjectSyllabusRepository subjectSyllabusRepository;

    @Mock
    private SubjectValidator subjectValidator;

    @Mock
    private SessionRepository sessionRepository;

    @Mock
    private ProgramSubjectRepository programSubjectRepository;

    @Mock
    private TeachingAssignmentRepository teachingAssignmentRepository;

    @InjectMocks
    private SubjectServiceImpl subjectService;

    @BeforeEach
    void setUpSecurityContext() {
        var auth = new UsernamePasswordAuthenticationToken(
                "admin",
                null,
                List.of(
                        new SimpleGrantedAuthority("SUBJECT_READ"),
                        new SimpleGrantedAuthority("SUBJECT_UPDATE")
                )
        );
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("getById - attaches exact totalSessions counted from SubjectSyllabus instead of duration / 4")
    void getById_WithConfiguredSyllabus_ReturnsRealSessionCount() {
        Subject subject = Subject.builder()
                .id(1L)
                .code("JAVA_CORE")
                .name("Java Core & OOP")
                .durationHours(40)
                .build();
        SubjectDTO mappedDto = SubjectDTO.builder()
                .code("JAVA_CORE")
                .name("Java Core & OOP")
                .durationHours(40)
                .build();
        mappedDto.setId(1L);

        SubjectSyllabus syllabus = SubjectSyllabus.builder()
                .subject(subject)
                .chaptersJson("""
                        [
                          {"name": "Ch 1", "sessions": [{"title": "S1"}, {"title": "S2"}, {"title": "S3"}]},
                          {"name": "Ch 2", "sessions": [{"title": "S4"}, {"title": "S5"}]},
                          {"name": "Ch 3", "sessions": [{"title": "S6"}, {"title": "S7"}, {"title": "S8"},
                                                        {"title": "S9"}, {"title": "S10"}, {"title": "S11"},
                                                        {"title": "S12"}, {"title": "S13"}]}
                        ]
                        """)
                .build();

        when(subjectRepository.findById(1L)).thenReturn(Optional.of(subject));
        when(subjectMapper.toResponse(subject)).thenReturn(mappedDto);
        when(subjectSyllabusRepository.findBySubject_IdIn(List.of(1L))).thenReturn(List.of(syllabus));

        SubjectDTO result = subjectService.getById(1L);

        assertEquals(13, result.getTotalSessions());
    }

    @Test
    @DisplayName("getById - returns 0 sessions when no SubjectSyllabus exists for topic")
    void getById_WithoutSyllabus_ReturnsZeroSessions() {
        Subject subject = Subject.builder()
                .id(2L)
                .code("LEGACY_JAVA_7")
                .name("Legacy Java 7")
                .durationHours(40)
                .build();
        SubjectDTO mappedDto = SubjectDTO.builder()
                .code("LEGACY_JAVA_7")
                .name("Legacy Java 7")
                .durationHours(40)
                .build();
        mappedDto.setId(2L);

        when(subjectRepository.findById(2L)).thenReturn(Optional.of(subject));
        when(subjectMapper.toResponse(subject)).thenReturn(mappedDto);
        when(subjectSyllabusRepository.findBySubject_IdIn(List.of(2L))).thenReturn(Collections.emptyList());

        SubjectDTO result = subjectService.getById(2L);

        assertEquals(0, result.getTotalSessions());
    }

    @Test
    @DisplayName("update - synchronizes linked ProgramSubject snapshots so training programs match updated duration")
    void update_SyncsLinkedProgramSubjectSnapshots() {
        Subject entity = Subject.builder()
                .id(1L)
                .code("JAVA_CORE")
                .name("Java Core")
                .version("1.0")
                .durationHours(40)
                .build();
        SubjectDTO request = SubjectDTO.builder()
                .code("JAVA_CORE")
                .name("Java Core & OOP")
                .version("1.0")
                .durationHours(30)
                .build();
        SubjectDTO updatedDto = SubjectDTO.builder()
                .code("JAVA_CORE")
                .name("Java Core & OOP")
                .version("1.0")
                .durationHours(30)
                .build();
        updatedDto.setId(1L);

        ProgramSubject link = ProgramSubject.builder()
                .id(10L)
                .subject(entity)
                .subjectCode("JAVA_CORE")
                .subjectName("Java Core")
                .subjectVersion("1.0")
                .durationHours(40)
                .orderIndex(1)
                .build();

        when(subjectRepository.findById(1L)).thenReturn(Optional.of(entity));
        when(subjectRepository.save(entity)).thenReturn(entity);
        when(subjectMapper.toResponse(entity)).thenReturn(updatedDto);
        when(programSubjectRepository.findBySubject_Id(1L)).thenReturn(List.of(link));
        when(subjectSyllabusRepository.findBySubject_IdIn(List.of(1L))).thenReturn(Collections.emptyList());

        SubjectDTO result = subjectService.update(1L, request);

        assertEquals(30, result.getDurationHours());
        assertEquals(30, link.getDurationHours());
        assertEquals("Java Core & OOP", link.getSubjectName());
        verify(programSubjectRepository).saveAll(List.of(link));
    }
}
