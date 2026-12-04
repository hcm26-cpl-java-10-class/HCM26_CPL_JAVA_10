package com.example.starter_project_2025.system.trainingprogram;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.training.TrainingClassRepository;
import com.example.starter_project_2025.system.training.entity.TrainingClass;
import com.example.starter_project_2025.system.trainingprogram.ProgramInsightDtos.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Read-only queries: classes using a program, version history of a program code,
 * and a subject-level comparison between two program versions.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProgramInsightService {

    private final TrainingProgramRepository programRepository;
    private final ClassTrainingProgramRepository classTrainingProgramRepository;
    private final TrainingClassRepository trainingClassRepository;

    public List<ClassInfo> findClasses(Long programId) {
        getProgram(programId);
        List<Long> classIds = classTrainingProgramRepository.findByProgram_Id(programId).stream()
                .map(ClassTrainingProgram::getClassId)
                .toList();
        if (classIds.isEmpty()) {
            return List.of();
        }
        return trainingClassRepository.findAllById(classIds).stream()
                .filter(c -> !Boolean.FALSE.equals(c.getIsActive()))
                .sorted(Comparator.comparing(TrainingClass::getStartDate,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .map(c -> new ClassInfo(c.getId(), c.getCode(), c.getName(), c.getStatus(),
                        c.getStartDate(), c.getEndDate(), c.getPlannedSize(), c.getSite()))
                .toList();
    }

    public List<VersionInfo> findVersions(Long programId) {
        TrainingProgram current = getProgram(programId);
        return programRepository.findByCodeIgnoreCaseOrderByIdAsc(current.getCode()).stream()
                .map(p -> new VersionInfo(
                        p.getId(), p.getCode(), p.getVersion(), p.getName(), p.getRegion(), p.getStatus(),
                        p.getSubjects().size(), totalHours(p),
                        classTrainingProgramRepository.countByProgram_Id(p.getId()),
                        p.getUpdatedAt(), Objects.equals(p.getId(), programId)))
                .toList();
    }

    public CompareResponse compare(Long baseId, Long targetId) {
        TrainingProgram base = getProgram(baseId);
        TrainingProgram target = getProgram(targetId);

        Map<String, ProgramSubject> baseMap = bySubjectCode(base);
        Map<String, ProgramSubject> targetMap = bySubjectCode(target);

        List<SubjectRef> added = new ArrayList<>();
        List<SubjectRef> removed = new ArrayList<>();
        List<MovedSubject> moved = new ArrayList<>();
        List<DurationChange> durationChanged = new ArrayList<>();
        List<VersionChange> versionChanged = new ArrayList<>();

        targetMap.forEach((code, t) -> {
            ProgramSubject b = baseMap.get(code);
            if (b == null) {
                added.add(ref(t));
                return;
            }
            if (!Objects.equals(b.getOrderIndex(), t.getOrderIndex())) {
                moved.add(new MovedSubject(t.resolveCode(), t.resolveName(), b.getOrderIndex(), t.getOrderIndex()));
            }
            if (!Objects.equals(b.resolveDurationHours(), t.resolveDurationHours())) {
                durationChanged.add(new DurationChange(t.resolveCode(), t.resolveName(),
                        b.resolveDurationHours(), t.resolveDurationHours()));
            }
            if (!Objects.equals(b.resolveVersion(), t.resolveVersion())) {
                versionChanged.add(new VersionChange(t.resolveCode(), t.resolveName(),
                        b.resolveVersion(), t.resolveVersion()));
            }
        });
        baseMap.forEach((code, b) -> {
            if (!targetMap.containsKey(code)) {
                removed.add(ref(b));
            }
        });

        Comparator<SubjectRef> byOrder = Comparator.comparing(SubjectRef::orderIndex,
                Comparator.nullsLast(Comparator.naturalOrder()));
        added.sort(byOrder);
        removed.sort(byOrder);
        moved.sort(Comparator.comparing(MovedSubject::toOrder, Comparator.nullsLast(Comparator.naturalOrder())));

        List<FieldChange> metadata = new ArrayList<>();
        addChange(metadata, "name", base.getName(), target.getName());
        addChange(metadata, "region", base.getRegion(), target.getRegion());
        addChange(metadata, "technicalGroup", base.getTechnicalGroup(), target.getTechnicalGroup());
        addChange(metadata, "contentLink", base.getContentLink(), target.getContentLink());
        addChange(metadata, "description", base.getDescription(), target.getDescription());

        int delta = totalHours(target) - totalHours(base);
        CompareSummary summary = new CompareSummary(added.size(), removed.size(), moved.size(),
                durationChanged.size(), versionChanged.size(), metadata.size(), delta);

        return new CompareResponse(brief(base), brief(target), metadata, added, removed, moved,
                durationChanged, versionChanged, summary);
    }

    private TrainingProgram getProgram(Long id) {
        return programRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Training program not found with ID: " + id));
    }

    private static Map<String, ProgramSubject> bySubjectCode(TrainingProgram p) {
        return p.getSubjects().stream()
                .filter(ps -> ps.resolveCode() != null)
                .collect(Collectors.toMap(
                        ps -> ps.resolveCode().trim().toUpperCase(Locale.ROOT),
                        Function.identity(),
                        (first, second) -> first,
                        LinkedHashMap::new));
    }

    private static SubjectRef ref(ProgramSubject ps) {
        return new SubjectRef(ps.resolveCode(), ps.resolveName(), ps.resolveVersion(),
                ps.resolveDurationHours(), ps.getOrderIndex());
    }

    private static int totalHours(TrainingProgram p) {
        return p.getSubjects().stream()
                .mapToInt(s -> s.resolveDurationHours() == null ? 0 : s.resolveDurationHours())
                .sum();
    }

    private static ProgramBrief brief(TrainingProgram p) {
        return new ProgramBrief(p.getId(), p.getCode(), p.getName(), p.getVersion(), p.getStatus(),
                p.getSubjects().size(), totalHours(p));
    }

    private static void addChange(List<FieldChange> list, String field, String from, String to) {
        String a = from == null ? "" : from.trim();
        String b = to == null ? "" : to.trim();
        if (!a.equals(b)) {
            list.add(new FieldChange(field, from, to));
        }
    }
}
