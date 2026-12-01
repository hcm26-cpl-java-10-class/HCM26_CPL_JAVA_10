package com.example.starter_project_2025.init;

import com.example.starter_project_2025.system.subject.Subject;
import com.example.starter_project_2025.system.subject.SubjectRepository;
import com.example.starter_project_2025.system.subject.SubjectSyllabus;
import com.example.starter_project_2025.system.subject.SubjectSyllabusMetrics;
import com.example.starter_project_2025.system.subject.SubjectSyllabusRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SubjectSyllabusDataInitializerTest {

    @Mock
    private SubjectRepository subjectRepository;

    @Mock
    private SubjectSyllabusRepository subjectSyllabusRepository;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("Enabled by default (matchIfMissing = true) so team members receive seeded sessions")
    void conditionalOnProperty_isEnabledByDefault() {
        ConditionalOnProperty annotation =
                SubjectSyllabusDataInitializer.class.getAnnotation(ConditionalOnProperty.class);
        assertNotNull(annotation);
        assertTrue(annotation.matchIfMissing());
        assertEquals("true", annotation.havingValue());
    }

    @Test
    @DisplayName("run - seeds missing syllabi for canonical topics and preserves existing ones")
    void run_seedsMissingSyllabiAndPreservesExisting() {
        SubjectSyllabusDataInitializer initializer = new SubjectSyllabusDataInitializer(
                subjectRepository,
                subjectSyllabusRepository,
                objectMapper
        );

        Map<String, Subject> byCode = Map.of(
                "JAVA_CORE", subject(1L, "JAVA_CORE", "Java Core"),
                "SPRING_BOOT", subject(2L, "SPRING_BOOT", "Spring Boot"),
                "DATABASE_SQL", subject(3L, "DATABASE_SQL", "Database SQL"),
                "REACT_FRONTEND", subject(4L, "REACT_FRONTEND", "React Frontend"),
                "DEVOPS_BASIC", subject(5L, "DEVOPS_BASIC", "DevOps Basic"),
                "TESTING_QA", subject(6L, "TESTING_QA", "Testing QA")
        );

        byCode.forEach((code, subj) -> {
            when(subjectRepository.findByCodeAndVersion(code, "1.0")).thenReturn(Optional.of(subj));
            if ("JAVA_CORE".equals(code)) {
                when(subjectSyllabusRepository.findBySubject_Id(subj.getId()))
                        .thenReturn(Optional.of(SubjectSyllabus.builder().subject(subj).build()));
            } else {
                when(subjectSyllabusRepository.findBySubject_Id(subj.getId())).thenReturn(Optional.empty());
            }
        });
        when(subjectSyllabusRepository.save(any(SubjectSyllabus.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        initializer.run();

        ArgumentCaptor<SubjectSyllabus> savedCaptor = ArgumentCaptor.forClass(SubjectSyllabus.class);
        verify(subjectSyllabusRepository, times(5)).save(savedCaptor.capture());

        Map<String, Integer> seededCounts = new LinkedHashMap<>();
        for (SubjectSyllabus saved : savedCaptor.getAllValues()) {
            seededCounts.put(saved.getSubject().getCode(), SubjectSyllabusMetrics.countSessions(saved));
        }

        assertEquals(Map.of(
                "SPRING_BOOT", 15,
                "DATABASE_SQL", 10,
                "REACT_FRONTEND", 13,
                "DEVOPS_BASIC", 7,
                "TESTING_QA", 7
        ), seededCounts);
    }

    private Subject subject(Long id, String code, String name) {
        Subject s = Subject.builder()
                .code(code)
                .name(name)
                .version("1.0")
                .description(name + " description")
                .durationHours(40)
                .isActive(true)
                .build();
        s.setId(id);
        return s;
    }
}
