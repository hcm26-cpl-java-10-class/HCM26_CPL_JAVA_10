package com.example.starter_project_2025.system.management.studenttransfer;

import com.example.starter_project_2025.exception.BadRequestException;
import com.example.starter_project_2025.system.notification.NotificationRepository;
import com.example.starter_project_2025.system.notification.NotificationService;
import com.example.starter_project_2025.system.notification.email.EmailDispatchService;
import com.example.starter_project_2025.system.rbac.role.Role;
import com.example.starter_project_2025.system.rbac.user.User;
import com.example.starter_project_2025.system.rbac.user.UserRepository;
import com.example.starter_project_2025.system.training.ClassEnrollmentRepository;
import com.example.starter_project_2025.system.training.TrainingClassRepository;
import com.example.starter_project_2025.system.training.entity.TrainingClass;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class StudentTransferServiceTest {
    @Mock
    private StudentTransferRepository transfers;
    @Mock
    private StudentTransferHistoryRepository history;
    @Mock
    private UserRepository users;
    @Mock
    private com.example.starter_project_2025.system.demo.department.DepartmentRepository departments;
    @Mock
    private TrainingClassRepository classes;
    @Mock
    private ClassEnrollmentRepository classEnrollments;
    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private NotificationService notifications;
    @Mock
    private EmailDispatchService emailDispatch;

    @InjectMocks
    private StudentTransferService service;

    private User student;
    private StudentTransfer transfer;
    private TrainingClass targetClass;

    @BeforeEach
    void setUp() {
        student = User.builder()
                .id(10L)
                .email("student@example.com")
                .firstName("Test")
                .lastName("Student")
                .isActive(true)
                .roles(new HashSet<>(Set.of(Role.builder().name("STUDENT").build())))
                .departments(new HashSet<>())
                .build();
        targetClass = new TrainingClass();
        targetClass.setId(20L);
        targetClass.setCode("CLASS-20");
        targetClass.setStatus("active");
        targetClass.setPlannedSize(30);
        transfer = StudentTransfer.builder()
                .id(30L)
                .student(student)
                .oldClassId(null)
                .newClassId(20L)
                .newClassName("CLASS-20")
                .reason("Change of class")
                .reasonCategory(StudentTransferReasonCategory.CHANGE_OF_CLASS)
                .status(StudentTransfer.Status.PENDING)
                .build();

        when(transfers.findById(30L)).thenReturn(Optional.of(transfer));
        when(users.findById(10L)).thenReturn(Optional.of(student));
        when(classEnrollments.findByTraineeIdAndIsActiveTrue(10L)).thenReturn(List.of());
        when(classes.findAnyForUpdate(20L)).thenReturn(Optional.of(targetClass));
        when(classEnrollments.occupiedSeats(20L)).thenReturn(5L);
    }

    @Test
    void validationPassesWhenAllTransferConditionsAreMet() {
        when(transfers.existsByStudent_IdAndStatusAndIdNot(10L, StudentTransfer.Status.PENDING, 30L))
                .thenReturn(false);

        StudentTransferValidationDTO result = service.validate(30L, null);

        assertTrue(result.passed());
        assertTrue(result.checks().stream().allMatch(StudentTransferValidationDTO.Check::passed));
        ArgumentCaptor<StudentTransferHistory> historyCaptor = ArgumentCaptor.forClass(StudentTransferHistory.class);
        verify(history).save(historyCaptor.capture());
        assertTrue(historyCaptor.getValue().getAction() == StudentTransferHistory.Action.VALIDATION_PASSED);
    }

    @Test
    void validationFailsForDuplicatePendingRequestAndApprovalIsBlocked() {
        when(transfers.existsByStudent_IdAndStatusAndIdNot(10L, StudentTransfer.Status.PENDING, 30L))
                .thenReturn(true);

        StudentTransferValidationDTO validation = service.validate(30L, null);

        assertFalse(validation.passed());
        assertFalse(validation.checks().stream()
                .filter(check -> check.key().equals("duplicateRequest"))
                .findFirst().orElseThrow().passed());
        when(users.findByIdForTransferUpdate(10L)).thenReturn(Optional.of(student));
        assertThrows(BadRequestException.class, () -> service.approve(30L, null, null));
        verify(transfers, never()).save(any(StudentTransfer.class));
        verify(emailDispatch, never()).send(any(), any(), any(), any(), any());
    }
}
