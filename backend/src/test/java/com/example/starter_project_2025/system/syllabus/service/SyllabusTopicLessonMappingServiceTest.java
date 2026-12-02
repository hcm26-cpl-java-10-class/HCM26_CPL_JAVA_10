package com.example.starter_project_2025.system.syllabus.service;

import com.example.starter_project_2025.exception.ConflictException;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.MappingItem;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.MappingPair;
import com.example.starter_project_2025.system.syllabus.dto.response.SyllabusCourseUsageResponses.MappingPreview;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class SyllabusTopicLessonMappingServiceTest {
    private final MappingPreview view = new MappingPreview(
            List.of(new MappingItem(1L,"Topic A","Section A"),new MappingItem(2L,"Topic B","Section A")),
            List.of(new MappingItem(11L,"Lesson A","Course Section"),new MappingItem(12L,"Lesson B","Course Section")),List.of());

    @Test void supportsManyToManyAndDeduplicates() {
        var pairs = List.of(new MappingPair(1L,11L),new MappingPair(1L,12L),new MappingPair(2L,11L),new MappingPair(1L,11L));
        assertEquals(3,SyllabusTopicLessonMappingService.validate(view,pairs).size());
    }
    @Test void rejectsForeignTopicOrLesson() {
        assertThrows(ConflictException.class,()->SyllabusTopicLessonMappingService.validate(view,List.of(new MappingPair(99L,11L))));
        assertThrows(ConflictException.class,()->SyllabusTopicLessonMappingService.validate(view,List.of(new MappingPair(1L,99L))));
    }
    @Test void permitsPartialAndEmptyMapping() {
        assertEquals(1,SyllabusTopicLessonMappingService.validate(view,List.of(new MappingPair(1L,11L))).size());
        assertTrue(SyllabusTopicLessonMappingService.validate(view,List.of()).isEmpty());
    }
}
