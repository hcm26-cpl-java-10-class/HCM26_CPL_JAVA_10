package com.example.starter_project_2025.system.training;

import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.system.external_api.ExternalApiService;
import com.example.starter_project_2025.system.external_api.exception.ExternalApiException;
import com.example.starter_project_2025.system.training.entity.TrainingClass;
import com.example.starter_project_2025.system.trainingprogram.*;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Supplier;
import com.example.starter_project_2025.system.trainer.Trainer;
import com.example.starter_project_2025.system.external_api.dto.ExternalRoomDTO;
import com.example.starter_project_2025.system.external_api.dto.ExternalTrainerDTO;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ClassReadinessService {
    private final TrainingClassRepository classes;
    private final ExternalApiService directory;
    private final EntityManager entityManager;
    private final Clock trainingClassClock;

    public enum State { READY, NOT_READY, UNKNOWN, BLOCKED }
    public record Check(String key, String label, State status, String reason, String target, String action) {
        public Check(String key, String label, State status, String reason, String target) {
            this(key, label, status, reason, target, switch (key) {
                case "basic" -> "Mở Thiết lập lớp học và liên kết chương trình đang hoạt động có mã hoặc tên khớp với thông tin lớp.";
                case "trainer" -> "Mở Thiết lập lớp học và phân công giảng viên chính cho môn học hợp lệ trong suốt thời gian lớp. Chọn đúng giảng viên đã xác minh trong thông tin lớp.";
                case "enrollment" -> "Mở Danh sách học viên và lưu ít nhất một học viên đang học. Tổng số đang học và giữ chỗ không được vượt sĩ số dự kiến.";
                case "calendar" -> "Mở Lịch đào tạo > Quản lý buổi học. Lưu ít nhất một buổi chưa hủy trong thời gian lớp, với giờ kết thúc sau giờ bắt đầu. Bản nháp lịch không được tính là buổi học.";
                case "operations" -> "Điền loại hình và hình thức đào tạo. Lớp trực tuyến cần đường dẫn HTTP(S). Các hình thức còn lại cần tên phòng khớp duy nhất và đủ sức chứa.";
                default -> "";
            });
        }
    }
    public record Readiness(Long classId, List<Check> checks, int ready, int notReady, int unknown,
                            int blocked, int verified, long enrolledTrainees, Instant evaluatedAt,
                            Long daysUntilStart, Integer alertThreshold) {}
    public record Alert(Long classId, String code, LocalDate startDate, long daysUntilStart,
                        int threshold, Readiness readiness) {}
    private static final int ALERT_BATCH_SIZE = 200;
    private static final class EvidenceCounts {
        long occupied;
        long active;
        long sessions;
        long validSessions;
    }

    public Readiness get(Long classId) {
        var item = classes.findByIdAndIsActiveTrue(classId)
            .orElseThrow(() -> new ResourceNotFoundException("Class not found"));
        return evaluateAll(List.of(item)).getFirst();
    }

    public List<Alert> alerts() {
        LocalDate today = LocalDate.now(trainingClassClock);
        var candidates = entityManager.createQuery("""
            select c from TrainingOperationClass c where c.isActive = true and c.status in ('planning','assigned')
            and c.startDate between :today and :through order by c.startDate, c.id
            """, TrainingClass.class).setParameter("today", today).setParameter("through", today.plusDays(7)).getResultList();
        List<Alert> result = new ArrayList<>();
        for (int offset = 0; offset < candidates.size(); offset += ALERT_BATCH_SIZE) {
            var batch = candidates.subList(offset, Math.min(offset + ALERT_BATCH_SIZE, candidates.size()));
            var evaluations = evaluateAll(batch);
            for (int i = 0; i < batch.size(); i++) {
                var evaluation = evaluations.get(i);
                if (evaluation.alertThreshold() != null) {
                    var item = batch.get(i);
                    result.add(new Alert(item.getId(), item.getCode(), item.getStartDate(), evaluation.daysUntilStart(),
                            evaluation.alertThreshold(), evaluation));
                }
            }
        }
        return result;
    }

    private List<Readiness> evaluateAll(List<TrainingClass> items) {
        var ids = items.stream().map(TrainingClass::getId).toList();
        Map<Long, TrainingClass> profiles = new HashMap<>();
        Map<Long, ClassTrainingProgram> links = new HashMap<>();
        Map<Long, List<TeachingAssignment>> teaching = new HashMap<>();
        Map<Long, Trainer> trainers = new HashMap<>();
        Map<Long, EvidenceCounts> counts = new HashMap<>();
        for (var item : items) { profiles.put(item.getId(), item); counts.put(item.getId(), new EvidenceCounts()); }
        for (var link : entityManager.createQuery("select l from ClassTrainingProgram l join fetch l.program where l.classId in :ids", ClassTrainingProgram.class)
                .setParameter("ids", ids).getResultList()) {
            if (Boolean.TRUE.equals(link.getIsActive())) links.put(link.getClassId(), link);
        }
        for (var assignment : entityManager.createQuery("""
            select a from TeachingAssignment a join fetch a.programSubject p join fetch p.program join fetch p.subject
            where a.classId in :ids order by a.effectiveFrom, a.id
            """, TeachingAssignment.class).setParameter("ids", ids).getResultList()) {
            teaching.computeIfAbsent(assignment.getClassId(), key -> new ArrayList<>()).add(assignment);
        }
        var trainerIds = items.stream().map(TrainingClass::getMasterTrainerId).filter(Objects::nonNull).distinct().toList();
        if (!trainerIds.isEmpty()) {
            for (var trainer : entityManager.createQuery("select distinct t from Trainer t left join fetch t.teachingTopics where t.id in :ids and t.isActive=true", Trainer.class)
                    .setParameter("ids", trainerIds).getResultList()) trainers.put(trainer.getId(), trainer);
        }
        for (var row : entityManager.createQuery("""
            select e.trainingClass.id,
                sum(case when e.status <> com.example.starter_project_2025.system.training.ClassEnrollment.Status.DROPPED_OUT then 1 else 0 end),
                sum(case when e.status = com.example.starter_project_2025.system.training.ClassEnrollment.Status.ACTIVE then 1 else 0 end)
            from ClassEnrollment e where e.isActive = true and e.trainingClass.id in :ids group by e.trainingClass.id
            """, Object[].class).setParameter("ids", ids).getResultList()) {
            var count = counts.get((Long) row[0]);
            count.occupied = ((Number) row[1]).longValue(); count.active = ((Number) row[2]).longValue();
        }
        for (var row : entityManager.createQuery("""
            select s.classId, s.startTime, s.endTime from Session s where s.classId in :ids and s.isActive=true
            and s.contextSource = com.example.starter_project_2025.system.demo.session.Session.ContextSource.INTERNAL
            and s.status <> com.example.starter_project_2025.system.demo.session.Session.SessionStatus.CANCELLED
            """, Object[].class).setParameter("ids", ids).getResultList()) {
            var item = profiles.get((Long) row[0]);
            var count = counts.get(item.getId()); count.sessions++;
            var start = (LocalDateTime) row[1]; var end = (LocalDateTime) row[2];
            if (item.getStartDate() != null && item.getEndDate() != null && !start.isBefore(item.getStartDate().atStartOfDay())
                    && !end.isAfter(item.getEndDate().plusDays(1).atStartOfDay()) && end.isAfter(start)) count.validSessions++;
        }
        var rooms = cachedDirectoryCall(directory::fetchRooms);
        var directoryTrainers = cachedDirectoryCall(() -> directory.fetchTrainers("active"));
        List<Readiness> result = new ArrayList<>();
        for (var item : items) result.add(evaluate(item, Optional.ofNullable(links.get(item.getId())),
                teaching.getOrDefault(item.getId(), List.of()), Optional.ofNullable(trainers.get(item.getMasterTrainerId())),
                counts.get(item.getId()), rooms, directoryTrainers));
        return result;
    }

    private Readiness evaluate(TrainingClass item, Optional<ClassTrainingProgram> link, List<TeachingAssignment> teaching,
            Optional<Trainer> trainer, EvidenceCounts counts, Supplier<List<ExternalRoomDTO>> rooms,
            Supplier<List<ExternalTrainerDTO>> directoryTrainers) {
        List<Check> checks = new ArrayList<>();
        checks.add(basic(item, link));
        checks.add(trainer(item, link, teaching, trainer, directoryTrainers));
        long occupied = counts.occupied; long active = counts.active;
        checks.add(new Check("enrollment", "Ghi danh học viên",
            active > 0 && occupied <= item.getPlannedSize() ? State.READY : State.NOT_READY,
            occupied > item.getPlannedSize() ? "Số học viên đã ghi danh vượt sĩ số dự kiến."
                : active == 0 ? "Chưa có học viên đang học."
                : active + " học viên đang học, đã dùng " + occupied + "/" + item.getPlannedSize() + " chỗ.", "trainees"));
        long sessions = counts.sessions; long validSessions = counts.validSessions;
        checks.add(new Check("calendar", "Lịch đào tạo",
            sessions > 0 && sessions == validSessions ? State.READY : State.NOT_READY,
            sessions == 0 ? "Chưa có buổi học nào chưa hủy."
                : sessions != validSessions ? "Một số buổi học nằm ngoài thời gian đào tạo hoặc có giờ không hợp lệ."
                : validSessions + " buổi học hợp lệ chưa hủy.", "calendar"));
        checks.add(operations(item, rooms));
        int ready = (int) checks.stream().filter(c -> c.status() == State.READY).count();
        int unknown = (int) checks.stream().filter(c -> c.status() == State.UNKNOWN).count();
        int blocked = (int) checks.stream().filter(c -> c.status() == State.BLOCKED).count();
        Long days = item.getStartDate() == null ? null : ChronoUnit.DAYS.between(LocalDate.now(trainingClassClock), item.getStartDate());
        Integer threshold = alertThreshold(item, days, ready == checks.size());
        return new Readiness(item.getId(), checks, ready, checks.size() - ready - unknown - blocked, unknown,
            blocked, checks.size() - unknown - blocked, occupied, trainingClassClock.instant(), days, threshold);
    }

    private Integer alertThreshold(TrainingClass item, Long days, boolean ready) {
        if (ready || days == null || days < 0 || days > 7 || !Set.of("planning", "assigned").contains(item.getStatus())) return null;
        if (days <= 1) return 1;
        return days <= 3 ? 3 : 7;
    }

    private static <T> Supplier<T> cachedDirectoryCall(Supplier<T> source) {
        return new Supplier<>() {
            private boolean loaded;
            private T value;
            private RuntimeException failure;
            public T get() {
                if (!loaded) {
                    try { value = source.get(); } catch (RuntimeException error) { failure = error; }
                    loaded = true;
                }
                if (failure != null) throw failure;
                return value;
            }
        };
    }

    private Check basic(TrainingClass item, Optional<ClassTrainingProgram> link) {
        if (blank(item.getCode()) || blank(item.getName()) || blank(item.getSite()) || blank(item.getProgram())
                || item.getStartDate() == null || item.getEndDate() == null || !item.getEndDate().isAfter(item.getStartDate()))
            return new Check("basic", "Thông tin cơ bản", State.NOT_READY, "Điền mã, tên, khu vực, chương trình và ngày đào tạo hợp lệ.", "edit");
        if (link.isEmpty()) return new Check("basic", "Thông tin cơ bản", State.UNKNOWN,
            "Lớp nội bộ " + item.getId() + " lưu chương trình '" + item.getProgram()
                + "', nhưng chưa có liên kết chương trình đang hoạt động.", "setup");
        var program = link.get().getProgram();
        boolean valid = Boolean.TRUE.equals(program.getIsActive()) && program.getStatus() == ProgramStatus.ACTIVE
            && (item.getProgram().trim().equalsIgnoreCase(program.getCode().trim()) || item.getProgram().trim().equalsIgnoreCase(program.getName().trim()));
        return new Check("basic", "Thông tin cơ bản", valid ? State.READY : State.NOT_READY,
            valid ? "Đã xác minh thông tin bắt buộc và chương trình liên kết."
                : "Chương trình liên kết đã ngừng hoạt động hoặc không khớp với thông tin lớp.", "setup");
    }

    private Check trainer(TrainingClass item, Optional<ClassTrainingProgram> link, List<TeachingAssignment> all,
            Optional<Trainer> trainer, Supplier<List<ExternalTrainerDTO>> directoryTrainers) {
        if (blank(item.getMasterTrainer())) return new Check("trainer", "Phân công giảng viên", State.NOT_READY,
            "Chưa chọn giảng viên chính.", "edit");
        if (link.isEmpty()) return new Check("trainer", "Phân công giảng viên", State.UNKNOWN,
            "Lớp nội bộ " + item.getId() + " chưa liên kết chương trình đang hoạt động. Tên giảng viên chính '"
                + item.getMasterTrainer() + "' chưa được xác minh. Tìm thấy " + all.size() + " phân công cho lớp.", "setup");
        if (!Boolean.TRUE.equals(link.get().getProgram().getIsActive()) || link.get().getProgram().getStatus() != ProgramStatus.ACTIVE)
            return new Check("trainer", "Phân công giảng viên", State.NOT_READY, "Chương trình liên kết của phân công đã ngừng hoạt động.", "setup");
        var main = all.stream()
            .filter(a -> Boolean.TRUE.equals(a.getIsActive()) && a.getRole() == AssignmentRole.MAIN)
            .filter(a -> !a.getEffectiveFrom().isAfter(item.getStartDate())
                && (a.getEffectiveTo() == null || !a.getEffectiveTo().isBefore(item.getEndDate())))
            .filter(a -> link.isPresent() && Objects.equals(a.getProgramSubject().getProgram().getId(), link.get().getProgram().getId()))
            .filter(a -> Boolean.TRUE.equals(a.getProgramSubject().getSubject().getIsActive())
                && a.getProgramSubject().getSubject().getStatus() == com.example.starter_project_2025.system.subject.SubjectStatus.ACTIVE)
            .toList();
        if (main.isEmpty()) return new Check("trainer", "Phân công giảng viên", State.UNKNOWN,
            "Chưa có phân công giảng viên chính đang hoạt động cho lớp " + item.getId() + " thuộc chương trình "
                + link.get().getProgram().getCode() + " trong giai đoạn " + item.getStartDate() + " đến " + item.getEndDate() + ".", "setup");
        if (item.getMasterTrainerId() != null) {
            boolean valid = trainer.filter(t -> t.getStatus() == com.example.starter_project_2025.system.trainer.TrainerStatus.ACTIVE)
                .filter(t -> main.stream().allMatch(a -> "INTERNAL".equals(a.getTrainerSource()) && Objects.equals(a.getTrainerId(), t.getId())
                    && t.getTeachingTopics().stream().anyMatch(s -> Objects.equals(s.getId(), a.getProgramSubject().getSubject().getId())))).isPresent();
            return new Check("trainer", "Phân công giảng viên", valid ? State.READY : State.NOT_READY,
                valid ? "Đã xác minh danh tính, trạng thái hoạt động và chuyên môn của giảng viên."
                    : "Giảng viên không hoạt động, chưa đủ điều kiện, không khớp hoặc phân công vẫn dùng tài khoản bên ngoài.", "setup");
        }
        if (directory.isSampleData()) return new Check("trainer", "Phân công giảng viên", State.BLOCKED,
            "Danh mục mẫu không thể xác minh điều kiện của giảng viên.", "setup");
        try {
            var trainers = directoryTrainers.get();
            if (directory.isSampleData()) return new Check("trainer", "Phân công giảng viên", State.BLOCKED,
                "Danh mục giảng viên trả về dữ liệu mẫu nên chưa thể xác minh.", "setup");
            var activeTrainers = trainers.stream().filter(t -> t.getId() != null && "active".equalsIgnoreCase(t.getStatus())).toList();
            var activeIds = activeTrainers.stream().map(t -> t.getId()).collect(java.util.stream.Collectors.toSet());
            boolean valid = main.stream().allMatch(a -> activeIds.contains(a.getTrainerId()));
            boolean matchesName = activeTrainers.stream().anyMatch(t -> main.stream().anyMatch(a -> Objects.equals(a.getTrainerId(), t.getId()))
                && (item.getMasterTrainer().trim().equalsIgnoreCase(t.getName()) || item.getMasterTrainer().trim().equalsIgnoreCase(t.getEmail())));
            return new Check("trainer", "Phân công giảng viên", valid && matchesName ? State.READY : State.NOT_READY,
                valid && matchesName ? "Đã xác minh phân công chính và danh tính giảng viên đang hoạt động."
                    : "Giảng viên được phân công không hoạt động, không tìm thấy hoặc không khớp giảng viên chính.", "setup");
        } catch (ExternalApiException ex) {
            return new Check("trainer", "Phân công giảng viên", State.BLOCKED,
                "Không thể truy cập danh mục giảng viên" + failure(ex) + ". Chưa thể xác minh điều kiện của giảng viên.", "setup");
        }
    }

    private Check operations(TrainingClass item, Supplier<List<ExternalRoomDTO>> roomDirectory) {
        if (blank(item.getDeliveryType()) || blank(item.getFormatType()) || blank(item.getLocation()))
            return new Check("operations", "Thông tin vận hành", State.NOT_READY,
                "Điền loại hình, hình thức đào tạo và địa điểm hoặc đường dẫn học trực tuyến.", "edit");
        String format = item.getFormatType().trim().toLowerCase(Locale.ROOT);
        boolean online = format.equals("online");
        if (!Set.of("online", "offline", "hybrid", "blended").contains(format)) return new Check("operations", "Thông tin vận hành",
            State.UNKNOWN, "Hình thức đào tạo đã lưu không được hỗ trợ: '" + item.getFormatType() + "'. Chọn một hình thức hợp lệ trong thông tin lớp.", "edit");
        if (online) {
            try {
                var uri = java.net.URI.create(item.getLocation());
                if (!("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                        || uri.getHost() == null) throw new IllegalArgumentException();
            } catch (IllegalArgumentException ex) {
                return new Check("operations", "Thông tin vận hành", State.NOT_READY, "Lớp trực tuyến cần đường dẫn họp HTTP(S) hợp lệ.", "edit");
            }
        } else {
            if (directory.isSampleData()) return new Check("operations", "Thông tin vận hành", State.BLOCKED,
                "Danh mục phòng mẫu không thể xác minh địa điểm đào tạo.", "edit");
            try {
                var rooms = roomDirectory.get();
                if (directory.isSampleData()) return new Check("operations", "Thông tin vận hành", State.BLOCKED,
                    "Danh mục phòng trả về dữ liệu mẫu nên chưa thể xác minh phòng và sức chứa.", "edit");
                var matches = rooms.stream()
                    .filter(room -> room.getName() != null && room.getName().equalsIgnoreCase(item.getLocation().trim())).toList();
                if (matches.size() != 1) return new Check("operations", "Thông tin vận hành", State.UNKNOWN,
                    "Địa điểm '" + item.getLocation() + "' khớp " + matches.size() + " phòng trong tổng số " + rooms.size()
                        + ". Cần tên phòng chính xác và duy nhất.", "edit");
                if (matches.getFirst().getId() == null) return new Check("operations", "Thông tin vận hành", State.UNKNOWN,
                    "Không thể xác minh vì phòng khớp không có mã trong danh mục.", "edit");
                var capacity = matches.getFirst().getCapacity();
                if (capacity == null || capacity <= 0) return new Check("operations", "Thông tin vận hành", State.UNKNOWN,
                    "Phòng '" + matches.getFirst().getName() + "' chưa có sức chứa hợp lệ. Sĩ số dự kiến là " + item.getPlannedSize() + ".", "edit");
                if (capacity < item.getPlannedSize()) return new Check("operations", "Thông tin vận hành", State.NOT_READY,
                    "Phòng '" + matches.getFirst().getName() + "' có sức chứa " + capacity + " thấp hơn sĩ số dự kiến " + item.getPlannedSize() + ".", "edit");
                return new Check("operations", "Thông tin vận hành", State.READY,
                    "Phòng " + matches.getFirst().getId() + " ('" + matches.getFirst().getName() + "') đã được xác minh. Sức chứa "
                        + capacity + " đáp ứng sĩ số dự kiến " + item.getPlannedSize() + ". Hình thức '" + item.getFormatType()
                        + "', loại hình '" + item.getDeliveryType() + "'.", "edit");
            } catch (ExternalApiException ex) {
                return new Check("operations", "Thông tin vận hành", State.BLOCKED,
                    "Không thể truy cập danh mục phòng" + failure(ex) + ". Chưa thể xác minh phòng và sức chứa.", "edit");
            }
        }
        return new Check("operations", "Thông tin vận hành", State.READY,
            "Hình thức đào tạo và đường dẫn học trực tuyến hợp lệ.", "edit");
    }

    private boolean blank(String value) { return value == null || value.isBlank(); }

    private String failure(ExternalApiException ex) {
        // Do not expose upstream bodies, credentials or internal connection strings.
        return ex.getStatusCode() > 0 ? " (HTTP " + ex.getStatusCode() + ")" : " (lỗi kết nối hoặc phản hồi)";
    }
}
