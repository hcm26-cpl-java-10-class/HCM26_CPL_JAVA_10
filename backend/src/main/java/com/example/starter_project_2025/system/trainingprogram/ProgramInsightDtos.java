package com.example.starter_project_2025.system.trainingprogram;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Read-only DTOs for the program "Classes", "Version History" and "Compare" features. */
public final class ProgramInsightDtos {

    private ProgramInsightDtos() {}

    /** A class that currently uses a training program. */
    public record ClassInfo(
            Long classId,
            String code,
            String name,
            String status,
            LocalDate startDate,
            LocalDate endDate,
            Integer plannedSize,
            String site
    ) {}

    /** One version (same program code) in the version history. */
    public record VersionInfo(
            Long id,
            String code,
            String version,
            String name,
            String region,
            ProgramStatus status,
            int subjectCount,
            int totalDurationHours,
            long classCount,
            LocalDateTime updatedAt,
            boolean current
    ) {}

    public record ProgramBrief(
            Long id,
            String code,
            String name,
            String version,
            ProgramStatus status,
            int subjectCount,
            int totalDurationHours
    ) {}

    public record FieldChange(String field, String from, String to) {}

    public record SubjectRef(String code, String name, String version, Integer durationHours, Integer orderIndex) {}

    public record MovedSubject(String code, String name, Integer fromOrder, Integer toOrder) {}

    public record DurationChange(String code, String name, Integer fromHours, Integer toHours) {}

    public record VersionChange(String code, String name, String fromVersion, String toVersion) {}

    public record CompareSummary(int added, int removed, int moved, int durationChanged,
                                 int versionChanged, int metadataChanged, int durationDeltaHours) {}

    /** Difference of {@code target} relative to {@code base}. */
    public record CompareResponse(
            ProgramBrief base,
            ProgramBrief target,
            List<FieldChange> metadataChanges,
            List<SubjectRef> added,
            List<SubjectRef> removed,
            List<MovedSubject> moved,
            List<DurationChange> durationChanged,
            List<VersionChange> versionChanged,
            CompareSummary summary
    ) {}
}
