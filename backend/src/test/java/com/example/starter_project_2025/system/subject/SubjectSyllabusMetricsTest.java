package com.example.starter_project_2025.system.subject;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Collections;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SubjectSyllabusMetricsTest {

    @Mock
    private SubjectSyllabusRepository subjectSyllabusRepository;

    @Test
    @DisplayName("countSessions - counts sessions across multiple chapters with varied durations")
    void countSessions_MultiChapterJson_ReturnsExactSessionCount() {
        String chaptersJson = """
                [
                  {
                    "id": "ch1",
                    "name": "Chapter 1: Foundations",
                    "sessions": [
                      {"id": "s1", "title": "Session 1", "durationHours": 2.5},
                      {"id": "s2", "title": "Session 2", "durationHours": 3.0},
                      {"id": "s3", "title": "Session 3", "durationHours": 3.5}
                    ]
                  },
                  {
                    "id": "ch2",
                    "name": "Chapter 2: Practice",
                    "sessions": [
                      {"id": "s4", "title": "Session 4", "durationHours": 4.0},
                      {"id": "s5", "title": "Session 5", "durationHours": 2.0}
                    ]
                  },
                  {
                    "id": "ch3",
                    "name": "Chapter 3: Empty"
                  }
                ]
                """;

        assertEquals(5, SubjectSyllabusMetrics.countSessions(chaptersJson));
    }

    @Test
    @DisplayName("countSessions - handles null, blank, and malformed JSON safely by returning 0")
    void countSessions_InvalidOrEmptyInput_ReturnsZero() {
        assertEquals(0, SubjectSyllabusMetrics.countSessions((SubjectSyllabus) null));
        assertEquals(0, SubjectSyllabusMetrics.countSessions((String) null));
        assertEquals(0, SubjectSyllabusMetrics.countSessions("   "));
        assertEquals(0, SubjectSyllabusMetrics.countSessions("{not-valid-json"));
        assertEquals(0, SubjectSyllabusMetrics.countSessions(Collections.emptyList()));
    }

    @Test
    @DisplayName("countSessionsBySubjectId - batch loads syllabus metrics keyed by subject ID")
    void countSessionsBySubjectId_ReturnsCountsPerSubject() {
        Subject javaSubject = Subject.builder().id(10L).code("JAVA_CORE").name("Java Core").build();
        Subject emptySubject = Subject.builder().id(20L).code("LEGACY_JAVA").name("Legacy Java").build();

        SubjectSyllabus javaSyllabus = SubjectSyllabus.builder()
                .subject(javaSubject)
                .chaptersJson("""
                        [
                          {"name": "Ch 1", "sessions": [{"title": "S1"}, {"title": "S2"}]},
                          {"name": "Ch 2", "sessions": [{"title": "S3"}]}
                        ]
                        """)
                .build();
        SubjectSyllabus emptySyllabus = SubjectSyllabus.builder()
                .subject(emptySubject)
                .chaptersJson("[]")
                .build();

        when(subjectSyllabusRepository.findBySubject_IdIn(List.of(10L, 20L, 30L)))
                .thenReturn(List.of(javaSyllabus, emptySyllabus));

        Map<Long, Integer> counts = SubjectSyllabusMetrics.countSessionsBySubjectId(
                subjectSyllabusRepository,
                List.of(10L, 20L, 30L, 10L)
        );

        assertEquals(3, counts.get(10L));
        assertEquals(0, counts.get(20L));
        assertEquals(false, counts.containsKey(30L));
    }

    @Test
    @DisplayName("countSessionsBySubjectId - skips query when subject IDs collection is empty")
    void countSessionsBySubjectId_EmptyIds_SkipsRepositoryQuery() {
        Map<Long, Integer> counts = SubjectSyllabusMetrics.countSessionsBySubjectId(
                subjectSyllabusRepository,
                Collections.emptyList()
        );

        assertEquals(Collections.emptyMap(), counts);
        verifyNoInteractions(subjectSyllabusRepository);
    }
}
