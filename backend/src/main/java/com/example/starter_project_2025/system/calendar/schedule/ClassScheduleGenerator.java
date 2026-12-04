package com.example.starter_project_2025.system.calendar.schedule;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.CourseScheduleDTO;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.ScheduleConfigDTO;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.ScheduleEntryDTO;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.SlotDef;
import com.example.starter_project_2025.system.calendar.schedule.ClassScheduleModels.SyllabusSessionDTO;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Pure schedule generator & chronological order calculator (stateless, side-effect free).
 * Packs course syllabus sessions sequentially into 4-hour slots (combining short 1h/2h sessions
 * that fit within slotHours without breaking syllabus order), falling back to ceil(durationHours / slotHours)
 * when a course has no syllabus sessions defined.
 */
public final class ClassScheduleGenerator {

    private static final double EPSILON = 1e-6;

    private ClassScheduleGenerator() {}

    public record PackedSlot(
            double totalHours,
            String summary
    ) {}

    public static boolean isWorkingDay(LocalDate date, ScheduleConfigDTO config) {
        int isoDay = date.getDayOfWeek().getValue(); // 1 (Monday) .. 7 (Sunday)
        Set<Integer> working = config.workingDays() == null || config.workingDays().isEmpty()
                ? Set.of(1, 2, 3, 4, 5)
                : new HashSet<>(config.workingDays());
        if (!working.contains(isoDay)) {
            return false;
        }
        if (config.holidays() != null && config.holidays().contains(date.toString())) {
            return false;
        }
        return true;
    }

    public static LocalDate nextWorkingDay(LocalDate from, ScheduleConfigDTO config) {
        LocalDate cursor = from;
        int guard = 0;
        while (!isWorkingDay(cursor, config)) {
            cursor = cursor.plusDays(1);
            if (++guard > 370) {
                throw new BadRequestException("No valid working day found in the schedule configuration (check workingDays/holidays).");
            }
        }
        return cursor;
    }

    /**
     * Sequentially packs syllabus sessions into slots of capacity {@code slotHours} (default 4h).
     * - Short consecutive sessions (e.g. 1h + 2h + 1h, or 2h + 2h) are combined into one 4h slot.
     * - A session that does not fit in the remaining capacity of the current slot starts a fresh slot
     *   (avoiding awkward mid-lesson splits when session duration <= slotHours).
     * - Only a single session longer than slotHours (e.g. 6h workshop) is split across consecutive slots.
     */
    public static List<PackedSlot> packSyllabusSessions(List<SyllabusSessionDTO> sessions, int slotHours) {
        if (sessions == null || sessions.isEmpty()) {
            return List.of();
        }
        double capacity = Math.max(1, slotHours);
        List<PackedSlot> packed = new ArrayList<>();
        List<String> currentLabels = new ArrayList<>();
        double currentHours = 0.0;

        for (SyllabusSessionDTO session : sessions) {
            if (session == null || session.durationHours() <= 0) {
                continue;
            }
            double remaining = session.durationHours();
            String baseLabel = formatSessionLabel(session);

            if (remaining > capacity + EPSILON) {
                if (!currentLabels.isEmpty()) {
                    packed.add(sealBucket(currentLabels, currentHours));
                    currentLabels.clear();
                    currentHours = 0.0;
                }
                int part = 1;
                while (remaining > capacity + EPSILON) {
                    packed.add(sealBucket(
                            List.of(baseLabel + " [Part " + part + "] (" + formatHours(capacity) + ")"),
                            capacity
                    ));
                    remaining -= capacity;
                    part++;
                }
                if (remaining > EPSILON) {
                    currentLabels.add(baseLabel + " [Part " + part + "] (" + formatHours(remaining) + ")");
                    currentHours = remaining;
                }
                continue;
            }

            if (!currentLabels.isEmpty() && currentHours + remaining > capacity + EPSILON) {
                packed.add(sealBucket(currentLabels, currentHours));
                currentLabels.clear();
                currentHours = 0.0;
            }

            currentLabels.add(baseLabel + " (" + formatHours(remaining) + ")");
            currentHours += remaining;

            if (currentHours >= capacity - EPSILON) {
                packed.add(sealBucket(currentLabels, currentHours));
                currentLabels.clear();
                currentHours = 0.0;
            }
        }

        if (!currentLabels.isEmpty()) {
            packed.add(sealBucket(currentLabels, currentHours));
        }

        return packed;
    }

    public static int calculateSlotsNeeded(CourseScheduleDTO course, int slotHours) {
        if (course == null) {
            return 0;
        }
        int safeSlotHours = Math.max(1, slotHours);
        if (course.syllabusSessions() != null && !course.syllabusSessions().isEmpty()) {
            List<PackedSlot> packed = packSyllabusSessions(course.syllabusSessions(), safeSlotHours);
            if (!packed.isEmpty()) {
                return packed.size();
            }
        }
        if (course.durationHours() == null || course.durationHours() <= 0) {
            return 0;
        }
        return (int) Math.ceil((double) course.durationHours() / safeSlotHours);
    }

    private static PackedSlot sealBucket(List<String> labels, double hours) {
        String joined = String.join(" + ", labels);
        String summary = labels.size() > 1
                ? joined + " [" + formatHours(hours) + "]"
                : joined;
        if (summary.length() > 250) {
            summary = summary.substring(0, 247) + "...";
        }
        return new PackedSlot(hours, summary);
    }

    private static String formatSessionLabel(SyllabusSessionDTO session) {
        String title = session.title() == null ? "" : session.title().trim();
        if (title.isEmpty()) {
            return "S" + session.sessionNumber();
        }
        return "S" + session.sessionNumber() + ": " + title;
    }

    private static String formatHours(double hours) {
        if (Math.abs(hours - Math.rint(hours)) < 1e-4) {
            return ((int) Math.rint(hours)) + "h";
        }
        return String.format(java.util.Locale.ROOT, "%.1fh", hours);
    }

    public static List<ScheduleEntryDTO> generate(
            Long classId,
            LocalDate classStartDate,
            List<CourseScheduleDTO> orderedCourses,
            ScheduleConfigDTO config
    ) {
        if (classStartDate == null) {
            throw new BadRequestException("Class is missing a start date (startDate). Please set it before generating.");
        }
        if (orderedCourses == null || orderedCourses.isEmpty()) {
            throw new BadRequestException("Training program has no courses.");
        }
        if (config == null || config.slotHours() <= 0 || config.slots() == null || config.slots().isEmpty()) {
            throw new BadRequestException("Invalid schedule slot configuration (ScheduleConfig).");
        }

        List<SlotDef> sortedSlots = config.slots().stream()
                .sorted(Comparator.comparingInt(SlotDef::slot))
                .toList();

        for (CourseScheduleDTO course : orderedCourses) {
            if (course == null) {
                throw new BadRequestException("Course is missing durationHours or syllabus sessions, cannot generate schedule.");
            }
            boolean hasSyllabus = course.syllabusSessions() != null && !course.syllabusSessions().isEmpty();
            boolean hasHours = course.durationHours() != null && course.durationHours() > 0;
            if (!hasSyllabus && !hasHours) {
                String label = course.code() != null ? course.code() : "Unknown";
                throw new BadRequestException("Course " + label + " is missing durationHours or <= 0, cannot generate schedule.");
            }
        }

        List<CourseScheduleDTO> courses = orderedCourses.stream()
                .sorted(Comparator.comparingInt(CourseScheduleDTO::orderIndex))
                .toList();

        List<ScheduleEntryDTO> result = new ArrayList<>();
        LocalDate currentDate = nextWorkingDay(classStartDate, config);
        int slotIdx = 0;

        for (CourseScheduleDTO course : courses) {
            List<PackedSlot> packedSlots = packSyllabusSessions(course.syllabusSessions(), config.slotHours());
            int slotsNeeded = !packedSlots.isEmpty()
                    ? packedSlots.size()
                    : (int) Math.ceil((double) course.durationHours() / config.slotHours());

            for (int order = 1; order <= slotsNeeded; order++) {
                SlotDef slotDef = sortedSlots.get(slotIdx);
                String dateStr = currentDate.toString();
                String entryId = "gen-" + classId + "-" + course.id() + "-" + dateStr + "-s" + slotDef.slot();
                String note = !packedSlots.isEmpty() ? packedSlots.get(order - 1).summary() : null;

                result.add(new ScheduleEntryDTO(
                        entryId,
                        classId,
                        course.id(),
                        course.code(),
                        course.name(),
                        dateStr,
                        null,
                        slotDef.slot(),
                        slotDef.start(),
                        slotDef.end(),
                        order,
                        false,
                        note
                ));

                slotIdx++;
                if (slotIdx >= sortedSlots.size()) {
                    slotIdx = 0;
                    currentDate = nextWorkingDay(currentDate.plusDays(1), config);
                }
            }
        }

        return result;
    }

    public static List<ScheduleEntryDTO> recomputeOrder(List<ScheduleEntryDTO> entries) {
        if (entries == null || entries.isEmpty()) {
            return List.of();
        }
        List<ScheduleEntryDTO> sorted = entries.stream()
                .sorted(Comparator.comparing(ScheduleEntryDTO::date)
                        .thenComparingInt(ScheduleEntryDTO::slot))
                .toList();

        Map<Long, Integer> counters = new HashMap<>();
        List<ScheduleEntryDTO> updated = new ArrayList<>(sorted.size());
        for (ScheduleEntryDTO item : sorted) {
            int nextOrder = counters.merge(item.courseId(), 1, Integer::sum);
            updated.add(new ScheduleEntryDTO(
                    item.id(),
                    item.classId(),
                    item.courseId(),
                    item.courseCode(),
                    item.courseName(),
                    item.date(),
                    item.actualDate(),
                    item.slot(),
                    item.startTime(),
                    item.endTime(),
                    nextOrder,
                    item.isManual(),
                    item.note()
            ));
        }
        return updated;
    }
}
