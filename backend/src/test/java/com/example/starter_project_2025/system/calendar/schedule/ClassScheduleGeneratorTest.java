package com.example.starter_project_2025.system.calendar.schedule;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.CourseScheduleDTO;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.ScheduleConfigDTO;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.ScheduleEntryDTO;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.SlotDef;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.SyllabusSessionDTO;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ClassScheduleGeneratorTest {

    private static final ScheduleConfigDTO DEFAULT_CONFIG = new ScheduleConfigDTO(
            4,
            List.of(
                    new SlotDef(1, "08:00", "12:00"),
                    new SlotDef(2, "13:00", "17:00")
            ),
            List.of(1, 2, 3, 4, 5),
            List.of()
    );

    @Test
    void packsShortSyllabusSessionsInto4HourSlotsAndChainsAcrossCourses() {
        // Course A: 1h + 2h + 1h (= 4h -> Slot 1) + 2h + 2h (= 4h -> Slot 2) + 3h (-> Slot 3) = 3 slots
        List<SyllabusSessionDTO> courseASessions = List.of(
                new SyllabusSessionDTO(1, "Intro", 1.0),
                new SyllabusSessionDTO(2, "Syntax", 2.0),
                new SyllabusSessionDTO(3, "Quiz", 1.0),
                new SyllabusSessionDTO(4, "OOP Part 1", 2.0),
                new SyllabusSessionDTO(5, "OOP Part 2", 2.0),
                new SyllabusSessionDTO(6, "Collections Lab", 3.0)
        );
        // Course B: 1.5h + 2.5h (= 4h -> Slot 1) + 2h (-> Slot 2) = 2 slots
        List<SyllabusSessionDTO> courseBSessions = List.of(
                new SyllabusSessionDTO(1, "Spring Setup", 1.5),
                new SyllabusSessionDTO(2, "REST API", 2.5),
                new SyllabusSessionDTO(3, "Security Quiz", 2.0)
        );
        List<CourseScheduleDTO> courses = List.of(
                new CourseScheduleDTO(10L, "JAVA_CORE", "Java Core", "1.0", 11, 1, 3, courseASessions),
                new CourseScheduleDTO(20L, "SPRING_BOOT", "Spring Boot", "1.0", 6, 2, 2, courseBSessions)
        );

        // 2026-10-05 is Monday
        List<ScheduleEntryDTO> entries = ClassScheduleGenerator.generate(
                1L, LocalDate.of(2026, 10, 5), courses, DEFAULT_CONFIG
        );

        assertEquals(5, entries.size());
        // Mon Slot 1: packed S1 (1h) + S2 (2h) + S3 (1h) [4h]
        assertEquals("2026-10-05", entries.get(0).date());
        assertEquals(1, entries.get(0).slot());
        assertTrue(entries.get(0).note().contains("S1: Intro (1h) + S2: Syntax (2h) + S3: Quiz (1h) [4h]"));

        // Mon Slot 2: packed S4 (2h) + S5 (2h) [4h]
        assertEquals("2026-10-05", entries.get(1).date());
        assertEquals(2, entries.get(1).slot());
        assertTrue(entries.get(1).note().contains("S4: OOP Part 1 (2h) + S5: OOP Part 2 (2h) [4h]"));

        // Tue Slot 1: S6 (3h)
        assertEquals("2026-10-06", entries.get(2).date());
        assertEquals(1, entries.get(2).slot());
        assertEquals(10L, entries.get(2).courseId());

        // Tue Slot 2: Course B starts immediately! S1 (1.5h) + S2 (2.5h) [4h]
        assertEquals("2026-10-06", entries.get(3).date());
        assertEquals(2, entries.get(3).slot());
        assertEquals(20L, entries.get(3).courseId());
        assertTrue(entries.get(3).note().contains("S1: Spring Setup (1.5h) + S2: REST API (2.5h) [4h]"));

        // Wed Slot 1: Course B S3 (2h)
        assertEquals("2026-10-07", entries.get(4).date());
        assertEquals(1, entries.get(4).slot());
        assertEquals(20L, entries.get(4).courseId());
    }

    @Test
    void splitsOversizedSingleSessionAbove4HoursAndCombinesRemainder() {
        // 6h workshop -> Part 1 (4h) in Slot 1, Part 2 (2h) + 2h Quiz = 4h in Slot 2
        List<SyllabusSessionDTO> sessions = List.of(
                new SyllabusSessionDTO(1, "Capstone Workshop", 6.0),
                new SyllabusSessionDTO(2, "Final Quiz", 2.0)
        );
        List<ClassScheduleGenerator.PackedSlot> packed = ClassScheduleGenerator.packSyllabusSessions(sessions, 4);
        assertEquals(2, packed.size());
        assertEquals(4.0, packed.get(0).totalHours(), 1e-6);
        assertTrue(packed.get(0).summary().contains("[Part 1]"));
        assertEquals(4.0, packed.get(1).totalHours(), 1e-6);
        assertTrue(packed.get(1).summary().contains("[Part 2]"));
        assertTrue(packed.get(1).summary().contains("Final Quiz"));
    }

    @Test
    void fallsBackToDurationHoursWhenCourseHasNoSyllabusAndSkipsWeekendsAndHolidays() {
        ScheduleConfigDTO withHoliday = new ScheduleConfigDTO(
                4,
                DEFAULT_CONFIG.slots(),
                List.of(1, 2, 3, 4, 5),
                List.of("2026-10-05") // Monday is a holiday
        );
        List<CourseScheduleDTO> courses = List.of(
                new CourseScheduleDTO(10L, "ODD_10H", "Odd 10h Course", "1.0", 10, 1, 3, List.of())
        );
        // Start on Saturday 2026-10-03 -> skips Sat/Sun AND Monday holiday -> starts Tuesday 2026-10-06
        List<ScheduleEntryDTO> entries = ClassScheduleGenerator.generate(
                1L, LocalDate.of(2026, 10, 3), courses, withHoliday
        );
        assertEquals(3, entries.size()); // ceil(10 / 4) = 3 slots
        assertEquals("2026-10-06", entries.get(0).date());
        assertEquals(1, entries.get(0).slot());
        assertEquals("2026-10-06", entries.get(1).date());
        assertEquals(2, entries.get(1).slot());
        assertEquals("2026-10-07", entries.get(2).date());
        assertEquals(1, entries.get(2).slot());
    }

    @Test
    void rejectsEmptyProgramInvalidDurationOrMissingStartDate() {
        assertThrows(BadRequestException.class, () ->
                ClassScheduleGenerator.generate(1L, LocalDate.of(2026, 10, 5), List.of(), DEFAULT_CONFIG));

        assertThrows(BadRequestException.class, () ->
                ClassScheduleGenerator.generate(1L, null,
                        List.of(new CourseScheduleDTO(1L, "A", "A", "1.0", 8, 1, 2, List.of())), DEFAULT_CONFIG));

        assertThrows(BadRequestException.class, () ->
                ClassScheduleGenerator.generate(1L, LocalDate.of(2026, 10, 5),
                        List.of(new CourseScheduleDTO(1L, "BAD", "Bad", "1.0", 0, 1, 0, List.of())), DEFAULT_CONFIG));
    }
}
