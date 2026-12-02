
package com.example.starter_project_2025.system.management.student;

import com.example.starter_project_2025.base.crud.domain.BaseCrudRepository;
import com.example.starter_project_2025.base.crud.mapper.BaseCrudMapper;
import com.example.starter_project_2025.base.crud.service.BaseCrudServiceImpl;
import com.example.starter_project_2025.base.crud.validation.ValidationContext;

import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.role.RoleRepository;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.management.studenttransfer.StudentTransferHistoryRepository;
import com.example.starter_project_2025.system.management.studenttransfer.StudentTransferRepository;
import com.example.starter_project_2025.system.notification.NotificationPreferenceRepository;
import com.example.starter_project_2025.system.notification.NotificationRepository;
import com.example.starter_project_2025.system.auth.token.onetime.OneTimeTokenRepository;
import com.example.starter_project_2025.system.auth.token.refresh.RefreshTokenRepository;

import com.example.starter_project_2025.system.training.ClassEnrollment;
import com.example.starter_project_2025.system.training.ClassEnrollmentRepository;
import com.example.starter_project_2025.system.training.TrainingClassRepository;
import com.example.starter_project_2025.system.training.entity.TrainingClass;

import java.util.HashSet;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class StudentServiceImpl
        extends BaseCrudServiceImpl<Student, Long, StudentDTO, StudentFilter>
        implements StudentService {

    StudentMapper studentMapper;
    StudentRepository studentRepository;
    RoleRepository roleRepository;
    UserRepository userRepository;
    TrainingClassRepository trainingClassRepository;
    ClassEnrollmentRepository classEnrollmentRepository;
    StudentTransferHistoryRepository studentTransferHistoryRepository;
    StudentTransferRepository studentTransferRepository;
    NotificationRepository notificationRepository;
    NotificationPreferenceRepository notificationPreferenceRepository;
    OneTimeTokenRepository oneTimeTokenRepository;
    RefreshTokenRepository refreshTokenRepository;
    PasswordEncoder passwordEncoder;
    JdbcTemplate jdbcTemplate;

    @Override
    protected BaseCrudRepository<Student, Long> getRepository() {
        return studentRepository;
    }

    @Override
    protected BaseCrudMapper<Student, StudentDTO> getMapper() {
        return studentMapper;
    }

    @Override
    protected String[] searchableFields() {
        return new String[]{
                "studentCode",
                "firstName",
                "lastName",
                "email"
        };
    }

    /**
     * Xử lý dữ liệu trước khi tạo Student.
     */
    @Override
    protected void beforeCreate(
            Student student,
            StudentDTO request,
            ValidationContext ctx
    ) {

        // Đặt loại tài khoản là STUDENT.
        student.setUserType("STUDENT");

        // Chuẩn hóa email.
        if (request.getEmail() != null) {
            request.setEmail(request.getEmail().trim());
            student.setEmail(request.getEmail());
        }

        // Kiểm tra email trùng.
        validateEmailUnique(
                request.getEmail(),
                null,
                ctx
        );

        // Kiểm tra mã sinh viên trùng.
        if (request.getStudentCode() != null
                && studentRepository.existsByStudentCode(
                        request.getStudentCode()
                )) {

            ctx.add(
                    "studentCode",
                    "Student code already exists"
            );
        }

        // Mặc định kích hoạt sinh viên.
        if (student.getIsActive() == null) {
            student.setIsActive(true);
        }

        // Trạng thái mặc định.
        if (student.getStatus() == null
                || student.getStatus().isBlank()) {

            student.setStatus("ACTIVE");
        }

        // Tạo mật khẩu tạm.
        String temporaryPassword = UUID.randomUUID().toString();

        student.setPasswordHash(
                passwordEncoder.encode(temporaryPassword)
        );

        // Thêm Role STUDENT.
        assignStudentRole(student);
    }

    /**
     * Xử lý sau khi tạo Student.
     */
    @Override
    protected void afterCreate(
            Student student,
            StudentDTO request
    ) {
        syncTrainingClasses(
                student,
                request.getTrainingClassIds()
        );
    }

    /**
     * Xóa dữ liệu phụ thuộc trực tiếp trước khi xóa Student.
     */
    @Override
    protected void beforeDelete(Student student) {
        Long studentId = student.getId();

        jdbcTemplate.update(
                "DELETE FROM user_locations WHERE user_id = ?",
                studentId
        );
        classEnrollmentRepository.deleteByTraineeId(studentId);
        studentTransferHistoryRepository.deleteByTransfer_Student_Id(studentId);
        studentTransferRepository.deleteByStudent_Id(studentId);
        notificationRepository.deleteByUser_Id(studentId);
        notificationPreferenceRepository.deleteByUser_Id(studentId);
        oneTimeTokenRepository.deleteAllByUserId(studentId);
        refreshTokenRepository.deleteAllByUserId(studentId);
    }

    /**
     * Xử lý dữ liệu trước khi cập nhật Student.
     */
    @Override
    protected void beforeUpdate(
            Student student,
            StudentDTO request,
            ValidationContext ctx
    ) {

        // Đảm bảo tài khoản vẫn là STUDENT.
        student.setUserType("STUDENT");

        // Kiểm tra email khi có email mới.
        if (request.getEmail() != null) {

            request.setEmail(request.getEmail().trim());

            validateEmailUnique(
                    request.getEmail(),
                    student.getId(),
                    ctx
            );

            student.setEmail(request.getEmail());
        }

        // Kiểm tra mã sinh viên trùng.
        if (request.getStudentCode() != null
                && !request.getStudentCode().equals(
                        student.getStudentCode()
                )
                && studentRepository.existsByStudentCode(
                        request.getStudentCode()
                )) {

            ctx.add(
                    "studentCode",
                    "Student code already exists"
            );
        }

        // Mặc định kích hoạt sinh viên.
        if (student.getIsActive() == null) {
            student.setIsActive(true);
        }

        // Trạng thái mặc định.
        if (student.getStatus() == null
                || student.getStatus().isBlank()) {

            student.setStatus("ACTIVE");
        }

        // Đảm bảo Student có Role STUDENT.
        assignStudentRole(student);
    }

    /**
     * Xử lý sau khi cập nhật Student.
     */
    @Override
    protected void afterUpdate(
            Student student,
            StudentDTO request
    ) {

        if (request.getTrainingClassIds() != null) {

            syncTrainingClasses(
                    student,
                    request.getTrainingClassIds()
            );
        }
    }

    /**
     * Kiểm tra email duy nhất trên toàn bộ bảng USERS.
     * Không phân biệt chữ hoa và chữ thường.
     */
    private void validateEmailUnique(
            String email,
            Long currentStudentId,
            ValidationContext ctx
    ) {

        if (email == null || email.isBlank()) {
            return;
        }

        User existing = userRepository
                .findByEmailIgnoreCase(email.trim())
                .orElse(null);

        if (existing != null
                && (currentStudentId == null
                || !existing.getId().equals(currentStudentId))) {

            ctx.add(
                    "email",
                    "Email này đã được sử dụng. Vui lòng nhập email khác."
            );
        }
    }

    /**
     * Thêm Role STUDENT mà không xóa Role hiện có.
     */
    private void assignStudentRole(Student student) {

        Role studentRole = roleRepository.findByName("STUDENT")
                .orElseThrow(() -> new IllegalStateException(
                        "Role STUDENT does not exist"
                ));

        if (student.getRoles() == null) {
            student.setRoles(new HashSet<>());
        }

        student.getRoles().add(studentRole);
    }

    /**
     * Đồng bộ Training Class vào bảng class_enrollments.
     */
    private void syncTrainingClasses(
            Student student,
            List<Long> requestedIds
    ) {

        List<Long> ids = requestedIds == null
                ? List.of()
                : requestedIds;

        Set<Long> selectedIds = new HashSet<>(ids);

        // Kiểm tra ID lớp bị trùng.
        if (selectedIds.size() != ids.size()) {

            throw new IllegalArgumentException(
                    "Training Class contains duplicated class IDs."
            );
        }

        // Kiểm tra ID lớp null.
        if (selectedIds.contains(null)) {

            throw new IllegalArgumentException(
                    "Training Class ID is required."
            );
        }

        // Bỏ ghi danh ở các lớp đã bỏ chọn.
        for (ClassEnrollment old :
                classEnrollmentRepository
                        .findByTraineeIdAndIsActiveTrue(
                                student.getId()
                        )) {

            if (!selectedIds.contains(
                    old.getTrainingClass().getId()
            )) {

                old.setIsActive(false);
            }
        }

        // Thêm hoặc khôi phục ghi danh.
        for (Long classId : selectedIds) {

            TrainingClass trainingClass =
                    trainingClassRepository
                            .findByIdAndIsActiveTrue(classId)
                            .orElseThrow(() ->
                                    new IllegalArgumentException(
                                            "Training Class not found: "
                                                    + classId
                                    )
                            );

            ClassEnrollment enrollment = classEnrollmentRepository
                    .findByTrainingClass_IdAndTraineeId(
                            classId,
                            student.getId()
                    )
                    .orElse(null);

            boolean alreadyEnrolled = enrollment != null
                    && Boolean.TRUE.equals(enrollment.getIsActive())
                    && enrollment.getStatus() == ClassEnrollment.Status.ACTIVE;
            if (enrollment == null) {
                enrollment = new ClassEnrollment();
                enrollment.setIsActive(false);
            }

            String status =
                    trainingClass.getStatus() == null
                            ? ""
                            : trainingClass.getStatus()
                                    .trim()
                                    .toLowerCase(Locale.ROOT);

            // Chỉ cho phép ghi danh lớp phù hợp.
            if (!alreadyEnrolled
                    && !Set.of(
                            "planning",
                            "assigned",
                            "active"
                    ).contains(status)) {

                throw new IllegalArgumentException(
                        "Only planning, assigned or active Training Classes "
                                + "can be newly selected: "
                                + trainingClass.getCode()
                );
            }

            // Kiểm tra số lượng chỗ còn lại.
            boolean needsSeat = !alreadyEnrolled;

            if (needsSeat
                    && classEnrollmentRepository.occupiedSeats(classId)
                    >= trainingClass.getPlannedSize()) {

                throw new IllegalArgumentException(
                        "Training Class is full: "
                                + trainingClass.getCode()
                );
            }

            // Cập nhật thông tin ghi danh.
            enrollment.setTrainingClass(trainingClass);
            enrollment.setTraineeId(student.getId());
            enrollment.setStudentId(student.getStudentCode());
            enrollment.setFullName(student.getFullName());
            enrollment.setPersonalEmail(student.getEmail());

            enrollment.setDob(
                    student.getDateOfBirth() == null
                            ? null
                            : student.getDateOfBirth().toString()
            );

            enrollment.setGender(student.getGender());

            enrollment.setIsActive(true);
            enrollment.setStatus(
                    ClassEnrollment.Status.ACTIVE
            );

            classEnrollmentRepository.save(enrollment);
        }

        classEnrollmentRepository.flush();
    }

    @Override
    public void syncTrainingClassesFromImport(Student student) {
        String trainingClassCodes = student.getTrainingClass();
        if (trainingClassCodes == null || trainingClassCodes.isBlank()) {
            syncTrainingClasses(student, List.of());
            return;
        }

        List<Long> classIds = new ArrayList<>();
        for (String code : Arrays.stream(trainingClassCodes.split(","))
                .map(String::trim)
                .filter(value -> !value.isBlank())
                .toList()) {
            TrainingClass trainingClass = trainingClassRepository.findByCodeIgnoreCase(code)
                    .filter(item -> Boolean.TRUE.equals(item.getIsActive()))
                    .orElseThrow(() -> new IllegalArgumentException(
                            "Active Training Class not found: " + code));
            classIds.add(trainingClass.getId());
        }
        syncTrainingClasses(student, classIds);
    }
}
