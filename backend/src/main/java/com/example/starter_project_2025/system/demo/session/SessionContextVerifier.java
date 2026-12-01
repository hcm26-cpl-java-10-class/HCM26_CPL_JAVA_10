package com.example.starter_project_2025.system.demo.session;

import com.example.starter_project_2025.base.crud.validation.ValidationContext;
import com.example.starter_project_2025.system.external_api.ExternalApiService;
import com.example.starter_project_2025.system.external_api.dto.ExternalTrainerDTO;
import com.example.starter_project_2025.system.external_api.exception.ExternalApiException;
import com.example.starter_project_2025.system.subject.SubjectRepository;
import com.example.starter_project_2025.system.trainer.Trainer;
import com.example.starter_project_2025.system.trainer.TrainerRepository;
import com.example.starter_project_2025.system.training.TrainingClassRepository;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/**
 * Verifies IDs in the directory selected by the caller. Internal and external IDs can overlap.
 */
@Component
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class SessionContextVerifier {

    private static final String ACTIVE = "active";

    ExternalApiService externalApiService;
    TrainingClassRepository classes;
    TrainerRepository trainers;
    SubjectRepository subjects;

    public void verifyInternalContext(Long classId, Long trainerId, Long topicId, ValidationContext ctx) {
        if (classId != null && !classes.existsByIdAndIsActiveTrue(classId)) {
            ctx.add("classId", "Không tìm thấy lớp học nội bộ đang hoạt động.");
        }
        verifyInternalTrainer(trainerId, ctx);
        if (topicId != null && topicId > 0 && !subjects.existsByIdAndIsActiveTrue(topicId)) {
            ctx.add("topicId", "Không tìm thấy môn học đang hoạt động.");
        }
    }

    public void verifyInternalTrainer(Long trainerId, ValidationContext ctx) {
        if (trainerId != null && trainers.findByIdAndIsActiveTrue(trainerId).filter(Trainer::isActiveTrainer).isEmpty()) {
            ctx.add("trainerId", "Không tìm thấy giảng viên nội bộ đang hoạt động.");
        }
    }

    /**
     * Remembers what was already asked, so a bulk operation (a file import) calls the master system once per
     * class and once for the trainer list instead of once per row. Use one instance per operation, never share it.
     */
    public static final class Memo {
        private final Map<Long, Boolean> classExists = new HashMap<>();
        private Set<Long> activeTrainerIds;
    }

    public void verifyClass(Long classId, ValidationContext ctx) {
        verifyClass(classId, ctx, new Memo());
    }

    public void verifyClass(Long classId, ValidationContext ctx, Memo memo) {
        if (classId == null) {
            return;
        }
        Boolean exists = memo.classExists.get(classId);
        if (exists == null) {
            exists = classExistsInMasterSystem(classId);
            memo.classExists.put(classId, exists);
        }
        if (!exists) {
            ctx.add("classId", "Class #" + classId + " does not exist in the master training system");
        }
    }

    public void verifyTrainer(Long trainerId, ValidationContext ctx) {
        verifyTrainer(trainerId, ctx, new Memo());
    }

    public void verifyTrainer(Long trainerId, ValidationContext ctx, Memo memo) {
        if (trainerId == null) {
            return;
        }
        if (memo.activeTrainerIds == null) {
            Set<Long> ids = new HashSet<>();
            java.util.List<ExternalTrainerDTO> directory;
            try {
                directory = externalApiService.fetchTrainers(ACTIVE);
            } catch (ExternalApiException ex) {
                throw directoryFailure(ex, "giảng viên");
            }
            verifyDirectorySource();
            for (ExternalTrainerDTO trainer : directory) {
                ids.add(trainer.getId());
            }
            memo.activeTrainerIds = ids;
        }
        if (!memo.activeTrainerIds.contains(trainerId)) {
            ctx.add("trainerId", "Trainer #" + trainerId + " is not an active trainer in the master training system");
        }
    }

    private boolean classExistsInMasterSystem(Long classId) {
        try {
            externalApiService.fetchClassById(classId);
        } catch (ExternalApiException ex) {
            if (ex.getStatusCode() == HttpStatus.NOT_FOUND.value()) {
                return false;
            }
            throw directoryFailure(ex, "lớp học");
        }
        verifyDirectorySource();
        return true;
    }

    private void verifyDirectorySource() {
        if (externalApiService.isSampleData()) {
            throw new ExternalApiException("Danh mục đào tạo bên ngoài chỉ có dữ liệu mẫu, chưa thể xác minh buổi học.");
        }
    }

    private static ExternalApiException directoryFailure(ExternalApiException cause, String directory) {
        String message = "Không thể xác minh danh mục " + directory + " từ hệ thống đào tạo bên ngoài.";
        if (cause.getStatusCode() == 0) return new ExternalApiException(message, cause);
        var translated = new ExternalApiException(message, cause.getStatusCode(), null);
        translated.initCause(cause);
        return translated;
    }
}
