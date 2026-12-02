package com.example.starter_project_2025.system.management.studenttransfer;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.exception.ResourceNotFoundException;
import com.example.starter_project_2025.security.UserPrincipal;
import com.example.starter_project_2025.system.demo.department.Department;
import com.example.starter_project_2025.system.demo.department.DepartmentRepository;
import com.example.starter_project_2025.system.management.student.Student;
import com.example.starter_project_2025.system.notification.NotificationCategory;
import com.example.starter_project_2025.system.notification.NotificationRepository;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.notification.email.EmailDispatchService;
import com.example.starter_project_2025.system.notification.email.EmailSendRequest;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.training.ClassEnrollment;
import com.example.starter_project_2025.system.training.ClassEnrollmentRepository;
import com.example.starter_project_2025.system.training.TrainingClassRepository;
import com.example.starter_project_2025.system.training.entity.TrainingClass;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class StudentTransferService {
    private final StudentTransferRepository transfers;
    private final StudentTransferHistoryRepository history;
    private final UserRepository users;
    private final DepartmentRepository departments;
    private final TrainingClassRepository classes;
    private final ClassEnrollmentRepository classEnrollments;
    private final NotificationRepository notificationRepository;
    private final NotificationService notifications;
    private final EmailDispatchService emailDispatch;

    @Transactional(readOnly = true)
    public Page<StudentTransferDTO> search(StudentTransfer.Status status, String search, int page, int size) {
        PageRequest request = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100),
                Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id")));
        return transfers.search(status, search == null || search.isBlank() ? null : search.trim(), request)
                .map(this::toDTO);
    }

    @Transactional
    public StudentTransferDTO create(StudentTransferRequest request, UserPrincipal principal) {
        return createOne(request.studentId(), request.newDepartmentId(), request.newClassId(),
                request.detailedExplanation(), request.effectiveDate(), principal);
    }

    @Transactional
    public List<StudentTransferDTO> bulkCreate(StudentTransferRequest.Bulk request, UserPrincipal principal) {
        if (request.studentIds() == null || request.studentIds().isEmpty()) {
            throw new BadRequestException("At least one student is required");
        }
        List<StudentTransferDTO> result = new ArrayList<>();
        for (Long studentId : request.studentIds().stream().distinct().toList()) {
            result.add(createOne(studentId, request.newDepartmentId(), request.newClassId(),
                    request.detailedExplanation(), request.effectiveDate(), principal));
        }
        return result;
    }

    @Transactional(readOnly = true)
    public List<StudentTransferHistoryDTO> history(Long transferId) {
        requireTransfer(transferId);
        return history.findByTransfer_IdOrderByActionDateAscIdAsc(transferId).stream()
                .map(this::toHistoryDTO)
                .toList();
    }

    @Transactional
    public StudentTransferValidationDTO validate(Long transferId, UserPrincipal principal) {
        StudentTransfer transfer = requireTransfer(transferId);
        StudentTransferValidationDTO result = validateTransfer(transfer);
        String summary = result.checks().stream()
                .filter(check -> !check.passed())
                .map(StudentTransferValidationDTO.Check::message)
                .reduce((left, right) -> left + "; " + right)
                .orElse("All transfer conditions are valid");
        recordHistory(transfer, result.passed()
                        ? StudentTransferHistory.Action.VALIDATION_PASSED
                        : StudentTransferHistory.Action.VALIDATION_FAILED,
                transfer.getStatus().name(), transfer.getStatus().name(), actor(principal), summary);
        return result;
    }

    @Transactional
    public StudentTransferDTO approve(Long transferId, StudentTransferDecisionRequest decision, UserPrincipal principal) {
        StudentTransfer transfer = requireTransfer(transferId);
        requirePending(transfer);
        users.findByIdForTransferUpdate(transfer.getStudent().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        StudentTransferValidationDTO validation = validateTransfer(transfer);
        if (!validation.passed()) {
            String failures = validation.checks().stream()
                    .filter(check -> !check.passed())
                    .map(StudentTransferValidationDTO.Check::message)
                    .reduce((left, right) -> left + "; " + right)
                    .orElse("Transfer validation failed");
            throw new BadRequestException(failures);
        }
        recordHistory(transfer, StudentTransferHistory.Action.VALIDATION_PASSED,
                transfer.getStatus().name(), transfer.getStatus().name(), actor(principal), "All transfer conditions are valid");

        User student = transfer.getStudent();
        if (transfer.getNewDepartmentId() != null) {
            Department department = departments.findById(transfer.getNewDepartmentId())
                    .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
            student.getDepartments().clear();
            student.getDepartments().add(department);
            users.save(student);
        }
        if (transfer.getNewClassId() != null) {
            TrainingClass target = classes.findForUpdate(transfer.getNewClassId())
                    .orElseThrow(() -> new ResourceNotFoundException("Training class not found"));
            for (ClassEnrollment enrollment : classEnrollments.findByTraineeIdAndIsActiveTrue(student.getId())) {
                if (enrollment.getStatus() == ClassEnrollment.Status.ACTIVE) {
                    enrollment.setStatus(ClassEnrollment.Status.INACTIVE);
                }
                enrollment.setIsActive(false);
            }
            ClassEnrollment targetEnrollment = classEnrollments
                    .findByTrainingClass_IdAndTraineeId(target.getId(), student.getId())
                    .orElse(new ClassEnrollment());
            targetEnrollment.setTrainingClass(target);
            targetEnrollment.setTraineeId(student.getId());
            targetEnrollment.setStudentId(student instanceof Student ? ((Student) student).getStudentCode() : null);
            targetEnrollment.setFullName(student.getFullName());
            targetEnrollment.setPersonalEmail(student.getEmail());
            targetEnrollment.setStatus(ClassEnrollment.Status.ACTIVE);
            targetEnrollment.setIsActive(true);
            classEnrollments.save(targetEnrollment);
        }

        transfer.setStatus(StudentTransfer.Status.APPROVED);
        transfer.setApprovedBy(actor(principal));
        transfer.setDecidedAt(LocalDateTime.now());
        transfer.setDecisionReason(decision == null ? null : decision.reason());
        StudentTransfer saved = transfers.save(transfer);
        recordHistory(saved, StudentTransferHistory.Action.APPROVE, "PENDING", "APPROVED",
                actor(principal), decision == null ? null : decision.reason());
        notifyStudent(saved, "approved", "Student transfer approved",
                "Your transfer request has been approved.", principal);
        return toDTO(saved);
    }

    @Transactional
    public StudentTransferDTO reject(Long transferId, StudentTransferDecisionRequest decision, UserPrincipal principal) {
        StudentTransfer transfer = requireTransfer(transferId);
        requirePending(transfer);
        users.findByIdForTransferUpdate(transfer.getStudent().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        transfer.setStatus(StudentTransfer.Status.REJECTED);
        transfer.setApprovedBy(actor(principal));
        transfer.setDecidedAt(LocalDateTime.now());
        transfer.setDecisionReason(decision == null ? null : decision.reason());
        StudentTransfer saved = transfers.save(transfer);
        recordHistory(saved, StudentTransferHistory.Action.REJECT, "PENDING", "REJECTED",
                actor(principal), decision == null ? null : decision.reason());
        notifyStudent(saved, "rejected", "Student transfer rejected",
                "Your transfer request has been rejected.", principal);
        return toDTO(saved);
    }

    @Transactional
    public StudentTransferDTO cancel(Long transferId, StudentTransferDecisionRequest decision, UserPrincipal principal) {
        StudentTransfer transfer = requireTransfer(transferId);
        requirePending(transfer);
        users.findByIdForTransferUpdate(transfer.getStudent().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        transfer.setStatus(StudentTransfer.Status.CANCELLED);
        transfer.setDecidedAt(LocalDateTime.now());
        transfer.setDecisionReason(decision == null ? null : decision.reason());
        StudentTransfer saved = transfers.save(transfer);
        recordHistory(saved, StudentTransferHistory.Action.CANCEL, "PENDING", "CANCELLED",
                actor(principal), decision == null ? null : decision.reason());
        String eventKey = "student-transfer-cancelled:" + saved.getId();
        String message = "Student transfer request " + saved.getId() + " has been cancelled.";
        for (User approver : users.findActiveStudentTransferApprovers(saved.getStudent().getTenantId())) {
            notifyRecipient(approver, saved, eventKey, "Student transfer cancelled", message, principal);
        }
        return toDTO(saved);
    }

    private StudentTransferDTO createOne(Long studentId, Long newDepartmentId, Long newClassId,
                                         String detailedExplanation,
                                         LocalDate effectiveDate, UserPrincipal principal) {
        if (detailedExplanation == null || detailedExplanation.isBlank()) {
            throw new BadRequestException("Detailed transfer explanation is required");
        }
        User student = users.findByIdForTransferUpdate(studentId)
                .orElseThrow(() -> new ResourceNotFoundException("Student not found"));
        if (!Boolean.TRUE.equals(student.getIsActive())
                || student.getRoles().stream().noneMatch(role -> "STUDENT".equalsIgnoreCase(role.getName()))) {
            throw new BadRequestException("Only active students can be transferred");
        }
        if (transfers.existsByStudent_IdAndStatus(studentId, StudentTransfer.Status.PENDING)) {
            throw new BadRequestException("A pending transfer request already exists for this student");
        }

        Department newDepartment = null;
        if (newDepartmentId != null) {
            newDepartment = departments.findById(newDepartmentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Department not found"));
            if (!Boolean.TRUE.equals(newDepartment.getIsActive())) {
                throw new BadRequestException("Transfer target department must be active");
            }
        }
        TrainingClass newClass = null;
        if (newClassId != null) {
            newClass = classes.findForUpdate(newClassId)
                    .orElseThrow(() -> new ResourceNotFoundException("Active training class not found"));
            requireOperationalClass(newClass);
            if (newClassId.equals(currentClassId(studentId))) {
                throw new BadRequestException("Student cannot be transferred to the current class");
            }
            requireCapacity(newClass);
        }
        if (newDepartmentId == null && newClassId == null) {
            throw new BadRequestException("Select a department or a training class");
        }

        Department oldDepartment = currentDepartment(student);
        ClassEnrollment oldEnrollment = currentEnrollment(studentId);
        StudentTransfer transfer = StudentTransfer.builder()
                .student(student)
                .oldDepartmentId(oldDepartment == null ? null : oldDepartment.getId())
                .oldDepartmentName(oldDepartment == null ? null : oldDepartment.getName())
                .newDepartmentId(newDepartment == null ? null : newDepartment.getId())
                .newDepartmentName(newDepartment == null ? null : newDepartment.getName())
                .oldClassId(oldEnrollment == null ? null : oldEnrollment.getTrainingClass().getId())
                .oldClassName(oldEnrollment == null ? null : oldEnrollment.getTrainingClass().getCode())
                .newClassId(newClass == null ? null : newClass.getId())
                .newClassName(newClass == null ? null : newClass.getCode())
                .reason(detailedExplanation.trim())
                .requestedBy(actor(principal))
                .effectiveDate(effectiveDate)
                .status(StudentTransfer.Status.PENDING)
                .build();
        StudentTransfer saved = transfers.save(transfer);
        recordHistory(saved, StudentTransferHistory.Action.CREATED, null, "PENDING",
                actor(principal), detailedExplanation.trim());
        notifyStudent(saved, "created", "Student transfer request created",
                "Your transfer request has been created and is pending approval.", principal);
        return toDTO(saved);
    }

    private StudentTransferValidationDTO validateTransfer(StudentTransfer transfer) {
        Long studentId = transfer.getStudent().getId();
        User student = users.findById(studentId).orElse(null);
        Department sourceDepartment = student == null ? null : currentDepartment(student);
        ClassEnrollment sourceEnrollment = student == null ? null : currentEnrollment(studentId);
        Long currentClassId = sourceEnrollment == null ? null : sourceEnrollment.getTrainingClass().getId();
        Department targetDepartment = transfer.getNewDepartmentId() == null ? null
                : departments.findById(transfer.getNewDepartmentId()).orElse(null);
        TrainingClass targetClass = transfer.getNewClassId() == null ? null
                : classes.findAnyForUpdate(transfer.getNewClassId()).orElse(null);

        List<StudentTransferValidationDTO.Check> checks = new ArrayList<>();
        boolean studentIsValid = student != null && Boolean.TRUE.equals(student.getIsActive())
                && student.getRoles().stream().anyMatch(role -> "STUDENT".equalsIgnoreCase(role.getName()));
        checks.add(new StudentTransferValidationDTO.Check("studentExists", "Student exists",
                studentIsValid, studentIsValid ? "Student exists and is active" : "Student is missing, inactive, or not a student"));

        boolean sourceDepartmentMatches = sameId(transfer.getOldDepartmentId(),
                sourceDepartment == null ? null : sourceDepartment.getId());
        checks.add(new StudentTransferValidationDTO.Check("sourceDepartment", "Source department matches",
                sourceDepartmentMatches, sourceDepartmentMatches ? "Current department matches the request"
                : "Student's current department has changed"));

        boolean targetDepartmentActive = transfer.getNewDepartmentId() == null
                || (targetDepartment != null && Boolean.TRUE.equals(targetDepartment.getIsActive()));
        checks.add(new StudentTransferValidationDTO.Check("targetDepartment", "Target department is active",
                targetDepartmentActive, targetDepartmentActive ? "Target department is active or not requested"
                : "Target department does not exist or is inactive"));

        boolean sourceClassMatches = sameId(transfer.getOldClassId(), currentClassId);
        checks.add(new StudentTransferValidationDTO.Check("sourceClass", "Source class matches",
                sourceClassMatches, sourceClassMatches ? "Current class matches the request"
                : "Student's current class has changed"));

        boolean targetClassActive = transfer.getNewClassId() == null
                || (targetClass != null && Boolean.TRUE.equals(targetClass.getIsActive())
                && isOperationalClass(targetClass));
        checks.add(new StudentTransferValidationDTO.Check("targetClass", "Target class is active",
                targetClassActive, targetClassActive ? "Target class is active or not requested"
                : "Target class does not exist, is inactive, or cannot accept students"));

        boolean differentClass = transfer.getNewClassId() == null
                || !transfer.getNewClassId().equals(currentClassId);
        checks.add(new StudentTransferValidationDTO.Check("differentClass", "Target differs from current class",
                differentClass, differentClass ? "Target class differs from the current class"
                : "Student is already assigned to the target class"));

        boolean noDuplicate = !transfers.existsByStudent_IdAndStatusAndIdNot(
                studentId, StudentTransfer.Status.PENDING, transfer.getId());
        checks.add(new StudentTransferValidationDTO.Check("duplicateRequest", "No duplicate pending request",
                noDuplicate, noDuplicate ? "No duplicate pending request" : "Another pending transfer request exists"));

        boolean capacityAvailable = transfer.getNewClassId() == null
                || (targetClass != null && (targetClass.getPlannedSize() == null
                || classEnrollments.occupiedSeats(targetClass.getId()) < targetClass.getPlannedSize()));
        checks.add(new StudentTransferValidationDTO.Check("classCapacity", "Class capacity available",
                capacityAvailable, capacityAvailable ? "Target class has available capacity"
                : "Target class is full"));

        return new StudentTransferValidationDTO(transfer.getId(),
                checks.stream().allMatch(StudentTransferValidationDTO.Check::passed), checks);
    }

    private void requireOperationalClass(TrainingClass trainingClass) {
        if (!isOperationalClass(trainingClass)) {
            throw new BadRequestException("Transfer target class must be planning, assigned or active");
        }
    }

    private boolean isOperationalClass(TrainingClass trainingClass) {
        String status = trainingClass.getStatus();
        return "planning".equalsIgnoreCase(status)
                || "assigned".equalsIgnoreCase(status)
                || "active".equalsIgnoreCase(status);
    }

    private void requireCapacity(TrainingClass trainingClass) {
        if (trainingClass.getPlannedSize() != null
                && classEnrollments.occupiedSeats(trainingClass.getId()) >= trainingClass.getPlannedSize()) {
            throw new BadRequestException("Transfer target class is full");
        }
    }

    private Long currentClassId(Long studentId) {
        ClassEnrollment enrollment = currentEnrollment(studentId);
        return enrollment == null ? null : enrollment.getTrainingClass().getId();
    }

    private ClassEnrollment currentEnrollment(Long studentId) {
        return classEnrollments.findByTraineeIdAndIsActiveTrue(studentId).stream()
                .filter(enrollment -> enrollment.getStatus() == ClassEnrollment.Status.ACTIVE)
                .findFirst().orElse(null);
    }

    private Department currentDepartment(User student) {
        return student.getDepartments().stream()
                .min((left, right) -> Long.compare(left.getId(), right.getId()))
                .orElse(null);
    }

    private boolean sameId(Long left, Long right) {
        return left == null ? right == null : left.equals(right);
    }

    private StudentTransfer requireTransfer(Long transferId) {
        return transfers.findById(transferId)
                .orElseThrow(() -> new ResourceNotFoundException("Transfer request not found"));
    }

    private void requirePending(StudentTransfer transfer) {
        if (transfer.getStatus() != StudentTransfer.Status.PENDING) {
            throw new BadRequestException("Only pending transfer requests can be decided");
        }
    }

    private User actor(UserPrincipal principal) {
        return principal == null ? null : principal.getUser();
    }

    private void recordHistory(StudentTransfer transfer, StudentTransferHistory.Action action,
                               String previousStatus, String newStatus, User actor, String comment) {
        history.save(StudentTransferHistory.builder()
                .transfer(transfer)
                .action(action)
                .previousStatus(previousStatus)
                .newStatus(newStatus)
                .actionBy(actor)
                .actionDate(LocalDateTime.now())
                .comment(comment)
                .build());
    }

    private void notifyStudent(StudentTransfer transfer, String event, String title, String message,
                               UserPrincipal principal) {
        notifyRecipient(transfer.getStudent(), transfer, "student-transfer-" + event + ":" + transfer.getId(),
                title, message, principal);
    }

    private void notifyRecipient(User recipient, StudentTransfer transfer, String eventKey,
                                 String title, String message, UserPrincipal principal) {
        notifications.createOnce(recipient.getId(), eventKey, title, message, "/student-transfers");
        User actionBy = actor(principal);
        String subject = title + " (#" + transfer.getId() + ")";
        String body = "<p>" + message + "</p><p>Previous class: "
                + (transfer.getOldClassName() == null ? "-" : transfer.getOldClassName())
                + "<br>New class: " + (transfer.getNewClassName() == null ? "-" : transfer.getNewClassName())
                + "</p>";
        String key = "student-transfer:" + transfer.getId() + ":" + eventKey + ":" + recipient.getId();
        if (eventKey.startsWith("student-transfer-approved:")) {
            key = notificationRepository.findByUser_IdAndEventKey(recipient.getId(), eventKey)
                    .map(notification -> "notification-read:" + notification.getId())
                    .orElse(key);
        }
        emailDispatch.send(
                recipient.getTenantId(),
                actionBy == null ? null : actionBy.getId(),
                actionBy == null ? null : actionBy.getEmail(),
                key,
                new EmailSendRequest(null, subject, body, NotificationCategory.SYSTEM,
                        "STUDENT_TRANSFER:" + transfer.getId(), null, List.of(recipient.getId()), null,
                        Map.of(), key, true)
        );
    }

    private StudentTransferHistoryDTO toHistoryDTO(StudentTransferHistory entry) {
        User student = entry.getTransfer().getStudent();
        return new StudentTransferHistoryDTO(
                entry.getId(),
                entry.getTransfer().getId(),
                student.getId(),
                student.getFullName(),
                entry.getAction().name(),
                entry.getPreviousStatus(),
                entry.getNewStatus(),
                entry.getActionBy() == null ? null : entry.getActionBy().getId(),
                entry.getActionBy() == null ? "System" : entry.getActionBy().getFullName(),
                entry.getActionDate(),
                entry.getComment()
        );
    }

    private StudentTransferDTO toDTO(StudentTransfer transfer) {
        User student = transfer.getStudent();
        String studentCode = student instanceof Student ? ((Student) student).getStudentCode() : null;
        return new StudentTransferDTO(
                transfer.getId(),
                student.getId(),
                studentCode,
                student.getFullName(),
                student.getEmail(),
                transfer.getOldDepartmentId(),
                transfer.getOldDepartmentName(),
                transfer.getNewDepartmentId(),
                transfer.getNewDepartmentName(),
                transfer.getOldClassId(),
                transfer.getOldClassName(),
                transfer.getNewClassId(),
                transfer.getNewClassName(),
                transfer.getReason(),
                transfer.getReasonCategory(),
                transfer.getStatus().name(),
                transfer.getRequestedBy() == null ? null : transfer.getRequestedBy().getId(),
                transfer.getRequestedBy() == null ? null : transfer.getRequestedBy().getFullName(),
                transfer.getApprovedBy() == null ? null : transfer.getApprovedBy().getId(),
                transfer.getApprovedBy() == null ? null : transfer.getApprovedBy().getFullName(),
                transfer.getEffectiveDate(),
                transfer.getCreatedAt(),
                transfer.getDecidedAt(),
                transfer.getDecisionReason()
        );
    }
}
