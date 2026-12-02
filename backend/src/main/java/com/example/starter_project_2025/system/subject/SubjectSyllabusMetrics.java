package com.example.starter_project_2025.system.subject;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.Collection;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Computes session counts and allocated minutes from persisted {@link SubjectSyllabus} chapters JSON.
 */
public final class SubjectSyllabusMetrics {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<List<Map<String, Object>>> CHAPTER_LIST_TYPE = new TypeReference<>() {};

    private SubjectSyllabusMetrics() {
    }

    public static int countSessions(SubjectSyllabus syllabus) {
        if (syllabus == null) {
            return 0;
        }
        return countSessions(syllabus.getChaptersJson());
    }

    public static int countSessions(String chaptersJson) {
        if (chaptersJson == null || chaptersJson.isBlank()) {
            return 0;
        }
        try {
            List<Map<String, Object>> chapters = MAPPER.readValue(chaptersJson, CHAPTER_LIST_TYPE);
            return countSessions(chapters);
        } catch (Exception ex) {
            return 0;
        }
    }

    public static int countSessions(List<Map<String, Object>> chapters) {
        if (chapters == null || chapters.isEmpty()) {
            return 0;
        }
        int total = 0;
        for (Map<String, Object> chapter : chapters) {
            if (chapter == null) {
                continue;
            }
            Object sessionsObj = chapter.get("sessions");
            if (sessionsObj instanceof Collection<?> sessions) {
                total += sessions.size();
            }
        }
        return total;
    }

    public static Map<Long, Integer> countSessionsBySubjectId(
            SubjectSyllabusRepository repository,
            Collection<Long> subjectIds
    ) {
        if (repository == null || subjectIds == null || subjectIds.isEmpty()) {
            return Collections.emptyMap();
        }
        List<Long> validIds = subjectIds.stream()
                .filter(id -> id != null)
                .distinct()
                .toList();
        if (validIds.isEmpty()) {
            return Collections.emptyMap();
        }
        List<SubjectSyllabus> syllabuses = repository.findBySubject_IdIn(validIds);
        if (syllabuses == null || syllabuses.isEmpty()) {
            return Collections.emptyMap();
        }
        Map<Long, Integer> counts = new HashMap<>();
        for (SubjectSyllabus syllabus : syllabuses) {
            if (syllabus != null && syllabus.getSubject() != null && syllabus.getSubject().getId() != null) {
                counts.put(syllabus.getSubject().getId(), countSessions(syllabus));
            }
        }
        return counts;
    }
}
